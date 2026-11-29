<?php
/* ==========================================================
   movimientos.php  -  API de ENTRADAS, DESPACHOS (salidas) y AJUSTES
   GET ?catalogos=1        -> productos (con existencia), proveedores y clientes
   GET ?tipo=ENTRADA|SALIDA|AJUSTE -> lista de movimientos de ese tipo
   POST accion=crear|modificar|eliminar (datos en JSON)
   El producto se identifica por id_producto (numero autoincremental).
   REGLA CLAVE: despues de cada cambio se revisa la existencia; si algun
   producto quedaria negativo, se deshace todo (rollback) y se avisa.
   ========================================================== */
require 'conexion.php';                        // trae $db
require 'eliminar.php';                        // trae eliminar_y_guardar()
header('Content-Type: application/json; charset=utf-8');

function responder($ok, $mensaje) { echo json_encode(['ok' => $ok, 'mensaje' => $mensaje]); exit; }
// Cancela la transaccion (si hay una) y responde con error
function fallar($db, $mensaje) { if ($db->inTransaction()) $db->rollBack(); responder(false, $mensaje); }
// Verifica que exista un registro (tabla y campo son constantes del codigo, no del usuario)
function existe($db, $tabla, $campo, $valor) {
    $st = $db->prepare("SELECT 1 FROM $tabla WHERE $campo = ?"); $st->execute([$valor]); return (bool)$st->fetchColumn();
}
// Devuelve la descripcion del primer producto que quedo con existencia negativa (o null)
function existenciaNegativa($db, $ids) {
    foreach (array_unique($ids) as $i) {
        $st = $db->prepare("SELECT existencia, descripcion FROM v_existencias WHERE id_producto = ?"); $st->execute([$i]);
        $fila = $st->fetch();
        if ($fila && $fila['existencia'] < 0) return $fila['descripcion'];
    }
    return null;
}

// ---------- LEER (GET) ----------
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    if (isset($_GET['catalogos'])) {
        echo json_encode([
            'productos'   => $db->query("SELECT id_producto, descripcion, existencia FROM v_existencias ORDER BY id_producto")->fetchAll(),
            'proveedores' => $db->query("SELECT id_proveedor, nombre FROM proveedores ORDER BY nombre")->fetchAll(),
            'clientes'    => $db->query("SELECT id_cliente, nombre FROM clientes ORDER BY nombre")->fetchAll(),
        ]);
        exit;
    }
    $grupos = ['ENTRADA' => ['ENTRADA'], 'SALIDA' => ['SALIDA'], 'AJUSTE' => ['AJUSTE+', 'AJUSTE-']];
    $tipos  = $grupos[$_GET['tipo'] ?? ''] ?? ['ENTRADA', 'SALIDA', 'AJUSTE+', 'AJUSTE-'];
    $marcas = implode(',', array_fill(0, count($tipos), '?'));
    $st = $db->prepare("SELECT m.id_movimiento, m.tipo, m.id_producto, p.descripcion AS producto, m.cantidad,
                               CASE m.tipo WHEN 'ENTRADA' THEN m.cantidad * p.costo WHEN 'SALIDA' THEN m.cantidad * p.precio ELSE NULL END AS total, m.fecha,
                               m.id_proveedor, m.id_cliente, COALESCE(pr.nombre, c.nombre, '-') AS tercero, m.comentario
                        FROM movimientos m
                        INNER JOIN productos p ON p.id_producto = m.id_producto
                        LEFT JOIN proveedores pr ON pr.id_proveedor = m.id_proveedor
                        LEFT JOIN clientes c ON c.id_cliente = m.id_cliente
                        WHERE m.tipo IN ($marcas) ORDER BY m.fecha DESC, m.id_movimiento DESC");
    $st->execute($tipos);
    echo json_encode($st->fetchAll());
    exit;
}

// ---------- ESCRIBIR (POST) ----------
$d      = json_decode(file_get_contents('php://input'), true) ?? [];
$accion = $d['accion'] ?? '';
$id     = (int)($d['id_movimiento'] ?? 0);

try {
    $db->beginTransaction();
    $ids = [];                                       // productos afectados por este cambio

    // En modificar y eliminar: el movimiento debe existir; guardamos su producto original
    if ($accion === 'modificar' || $accion === 'eliminar') {
        $st = $db->prepare("SELECT id_producto FROM movimientos WHERE id_movimiento = ?"); $st->execute([$id]);
        $viejo = $st->fetchColumn();
        if ($viejo === false) fallar($db, 'El movimiento no existe');
        $ids[] = $viejo;
    }

    if ($accion === 'eliminar') {
        // Copia el movimiento a movimientos_eliminados y lo borra de movimientos
        // (ya estamos dentro de una transaccion: si la existencia queda negativa, se deshace todo)
        if (!eliminar_y_guardar($db, 'movimientos', 'id_movimiento', $id)) fallar($db, 'El movimiento no existe');
        $texto = 'Movimiento eliminado';
    } elseif ($accion === 'crear' || $accion === 'modificar') {
        // ----- Validaciones -----
        $tipo = $d['tipo'] ?? '';
        if (!in_array($tipo, ['ENTRADA', 'SALIDA', 'AJUSTE+', 'AJUSTE-'], true)) fallar($db, 'Tipo de movimiento no valido');

        $cantidad = (string)($d['cantidad'] ?? '');
        if (!ctype_digit($cantidad) || (int)$cantidad < 1) fallar($db, 'La cantidad debe ser un numero entero mayor que cero');

        $fecha = $d['fecha'] ?? '';
        $f = DateTime::createFromFormat('Y-m-d', $fecha);
        if (!$f || $f->format('Y-m-d') !== $fecha) fallar($db, 'La fecha no es valida');

        $id_producto = (int)($d['id_producto'] ?? 0);
        if (!existe($db, 'productos', 'id_producto', $id_producto)) fallar($db, 'El producto no existe: registrelo primero');

        $coment = trim($d['comentario'] ?? '');
        $prov = null; $cli = null;
        if ($tipo === 'ENTRADA') {
            $prov = (int)($d['id_proveedor'] ?? 0);
            if (!existe($db, 'proveedores', 'id_proveedor', $prov)) fallar($db, 'Seleccione un proveedor valido');
        } elseif ($tipo === 'SALIDA') {
            $cli = (int)($d['id_cliente'] ?? 0);
            if (!existe($db, 'clientes', 'id_cliente', $cli)) fallar($db, 'Seleccione un cliente valido');
        } elseif ($coment === '') {
            fallar($db, 'El ajuste necesita un comentario que explique el motivo');
        }

        $valores = [$tipo, $id_producto, (int)$cantidad, $fecha, $prov, $cli, $coment];
        if ($accion === 'crear') {
            $db->prepare("INSERT INTO movimientos (tipo, id_producto, cantidad, fecha, id_proveedor, id_cliente, comentario)
                          VALUES (?,?,?,?,?,?,?)")->execute($valores);
            $texto = 'Movimiento registrado';
        } else {
            $db->prepare("UPDATE movimientos SET tipo=?, id_producto=?, cantidad=?, fecha=?, id_proveedor=?, id_cliente=?, comentario=?
                          WHERE id_movimiento = ?")->execute([...$valores, $id]);
            $texto = 'Movimiento actualizado';
        }
        $ids[] = $id_producto;
    } else {
        fallar($db, 'Accion no valida');
    }

    // ----- Regla de oro: el inventario nunca puede quedar negativo -----
    $malo = existenciaNegativa($db, $ids);
    if ($malo !== null) fallar($db, "Operacion rechazada: el producto $malo quedaria con existencia negativa");

    $db->commit();
    responder(true, $texto);

} catch (PDOException $e) {
    fallar($db, 'Error en la base de datos');
}