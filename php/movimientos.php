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

// responde con {ok, mensaje} en JSON y termina el script
function responder($ok, $mensaje) { echo json_encode(['ok' => $ok, 'mensaje' => $mensaje]); exit; }
// Cancela la transaccion (si hay una) y responde con error
function fallar($db, $mensaje) { if ($db->inTransaction()) $db->rollBack(); responder(false, $mensaje); }
// Verifica que exista un registro (tabla y campo son constantes del codigo, no del usuario)
function existe($db, $tabla, $campo, $valor) {
    $st = $db->prepare("SELECT 1 FROM $tabla WHERE $campo = ?"); $st->execute([$valor]); return (bool)$st->fetchColumn();
}
// Devuelve la descripcion del primer producto que quedo con existencia negativa (o null)
function existenciaNegativa($db, $ids) {
    // array_unique quita los ids repetidos para no revisar el mismo producto dos veces
    foreach (array_unique($ids) as $i) {
        $st = $db->prepare("SELECT existencia, descripcion FROM v_existencias WHERE id_producto = ?"); $st->execute([$i]);
        $fila = $st->fetch();
        if ($fila && $fila['existencia'] < 0) return $fila['descripcion'];
    }
    return null;
}

// ---------- LEER (GET) ----------
// si es GET solo quieren leer datos
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    // con ?catalogos=1 devolvemos las listas que usan los select del formulario: productos (con su existencia), proveedores y clientes
    if (isset($_GET['catalogos'])) {
        echo json_encode([
            'productos'   => $db->query("SELECT id_producto, descripcion, existencia FROM v_existencias ORDER BY id_producto")->fetchAll(),
            'proveedores' => $db->query("SELECT id_proveedor, nombre FROM proveedores ORDER BY nombre")->fetchAll(),
            'clientes'    => $db->query("SELECT id_cliente, nombre FROM clientes ORDER BY nombre")->fetchAll(),
        ]);
        exit;
    }
    // cada pantalla pide un grupo de tipos: los ajustes incluyen los dos (AJUSTE+ y AJUSTE-)
    $grupos = ['ENTRADA' => ['ENTRADA'], 'SALIDA' => ['SALIDA'], 'AJUSTE' => ['AJUSTE+', 'AJUSTE-']];
    // si el tipo que pidieron no existe se devuelven todos los movimientos (?? usa el valor de la derecha cuando no hay nada)
    $tipos  = $grupos[$_GET['tipo'] ?? ''] ?? ['ENTRADA', 'SALIDA', 'AJUSTE+', 'AJUSTE-'];
    // creamos tantos signos ? separados por coma como tipos haya, para el IN de la consulta
    $marcas = implode(',', array_fill(0, count($tipos), '?'));
    // consulta de los movimientos: el CASE calcula el total (entrada = cantidad por costo, salida = cantidad por precio, ajuste = NULL).
    // Los LEFT JOIN traen el nombre del proveedor o del cliente si tienen, y COALESCE pone un guion cuando no hay ninguno
    $st = $db->prepare("SELECT m.id_movimiento, m.tipo, m.id_producto, p.descripcion AS producto, m.cantidad,
                               CASE m.tipo WHEN 'ENTRADA' THEN m.cantidad * p.costo WHEN 'SALIDA' THEN m.cantidad * p.precio ELSE NULL END AS total, m.fecha,
                               m.id_proveedor, m.id_cliente, COALESCE(pr.nombre, c.nombre, '-') AS tercero, m.comentario
                        FROM movimientos m
                        INNER JOIN productos p ON p.id_producto = m.id_producto
                        LEFT JOIN proveedores pr ON pr.id_proveedor = m.id_proveedor
                        LEFT JOIN clientes c ON c.id_cliente = m.id_cliente
                        WHERE m.tipo IN ($marcas) ORDER BY m.fecha DESC, m.id_movimiento DESC");
    // ejecutamos mandando los tipos en lugar de los ?
    $st->execute($tipos);
    echo json_encode($st->fetchAll());
    exit;
}

// ---------- ESCRIBIR (POST) ----------
// ahora la parte de escribir (POST): leemos el JSON que mando el JavaScript
$d      = json_decode(file_get_contents('php://input'), true) ?? [];
// crear, modificar o eliminar
$accion = $d['accion'] ?? '';
// id del movimiento (solo cuando se modifica o elimina)
$id     = (int)($d['id_movimiento'] ?? 0);

try {
    // abrimos una transaccion: si algo sale mal despues, se deshace todo con rollback
    $db->beginTransaction();
    // aqui anotamos los productos que toca este cambio para revisar su existencia al final
    $ids = [];                                       // productos afectados por este cambio

    // En modificar y eliminar: el movimiento debe existir; guardamos su producto original
    // al modificar o eliminar primero revisamos que el movimiento exista y guardamos su producto original (por si lo cambian a otro producto)
    if ($accion === 'modificar' || $accion === 'eliminar') {
        $st = $db->prepare("SELECT id_producto FROM movimientos WHERE id_movimiento = ?"); $st->execute([$id]);
        $viejo = $st->fetchColumn();
        // fetchColumn devuelve false cuando no encontro nada
        if ($viejo === false) fallar($db, 'El movimiento no existe');
        // anotamos el producto original
        $ids[] = $viejo;
    }

    // ELIMINAR: se copia a movimientos_eliminados y se borra
    if ($accion === 'eliminar') {
        // Copia el movimiento a movimientos_eliminados y lo borra de movimientos
        // (ya estamos dentro de una transaccion: si la existencia queda negativa, se deshace todo)
        // si dentro de la transaccion la funcion no encuentra el movimiento, cancelamos
        if (!eliminar_y_guardar($db, 'movimientos', 'id_movimiento', $id)) fallar($db, 'El movimiento no existe');
        $texto = 'Movimiento eliminado';
    // CREAR o MODIFICAR: primero se validan todos los datos
    } elseif ($accion === 'crear' || $accion === 'modificar') {
        // ----- Validaciones -----
        // el tipo debe ser uno de los 4 permitidos (el true del in_array compara tambien el tipo de dato)
        $tipo = $d['tipo'] ?? '';
        if (!in_array($tipo, ['ENTRADA', 'SALIDA', 'AJUSTE+', 'AJUSTE-'], true)) fallar($db, 'Tipo de movimiento no valido');

        // la cantidad se recibe como texto para poder revisarla con ctype_digit
        $cantidad = (string)($d['cantidad'] ?? '');
        // ctype_digit es true solo si son puros numeros enteros; ademas debe ser 1 o mas
        if (!ctype_digit($cantidad) || (int)$cantidad < 1) fallar($db, 'La cantidad debe ser un numero entero mayor que cero');

        // la fecha debe venir como AAAA-MM-DD
        $fecha = $d['fecha'] ?? '';
        // intenta convertir el texto a fecha con ese formato
        $f = DateTime::createFromFormat('Y-m-d', $fecha);
        // se compara de vuelta para rechazar fechas que no existen como 2026-02-31
        if (!$f || $f->format('Y-m-d') !== $fecha) fallar($db, 'La fecha no es valida');

        // el producto debe existir (no se puede mover algo que no esta registrado)
        $id_producto = (int)($d['id_producto'] ?? 0);
        // si no existe, se avisa que lo registren primero
        if (!existe($db, 'productos', 'id_producto', $id_producto)) fallar($db, 'El producto no existe: registrelo primero');

        // comentario sin espacios sobrantes
        $coment = trim($d['comentario'] ?? '');
        // proveedor y cliente empiezan en null porque cada tipo usa uno distinto (la base guarda NULL)
        $prov = null; $cli = null;
        // una ENTRADA necesita un proveedor que exista
        if ($tipo === 'ENTRADA') {
            $prov = (int)($d['id_proveedor'] ?? 0);
            if (!existe($db, 'proveedores', 'id_proveedor', $prov)) fallar($db, 'Seleccione un proveedor valido');
        // una SALIDA necesita un cliente que exista
        } elseif ($tipo === 'SALIDA') {
            $cli = (int)($d['id_cliente'] ?? 0);
            if (!existe($db, 'clientes', 'id_cliente', $cli)) fallar($db, 'Seleccione un cliente valido');
        // los AJUSTES no llevan proveedor ni cliente pero si un comentario obligatorio con el motivo
        } elseif ($coment === '') {
            fallar($db, 'El ajuste necesita un comentario que explique el motivo');
        }

        // los valores en el mismo orden de las columnas del INSERT y del UPDATE
        $valores = [$tipo, $id_producto, (int)$cantidad, $fecha, $prov, $cli, $coment];
        if ($accion === 'crear') {
            // consulta preparada para guardar el movimiento nuevo
            $db->prepare("INSERT INTO movimientos (tipo, id_producto, cantidad, fecha, id_proveedor, id_cliente, comentario)
                          VALUES (?,?,?,?,?,?,?)")->execute($valores);
            $texto = 'Movimiento registrado';
        } else {
            // consulta preparada para actualizar el movimiento con ese id (el id va de ultimo)
            $db->prepare("UPDATE movimientos SET tipo=?, id_producto=?, cantidad=?, fecha=?, id_proveedor=?, id_cliente=?, comentario=?
                          WHERE id_movimiento = ?")->execute([...$valores, $id]);
            $texto = 'Movimiento actualizado';
        }
        // anotamos tambien el producto nuevo (puede ser distinto al original si lo cambiaron al modificar)
        $ids[] = $id_producto;
    } else {
        // si llego una accion desconocida
        fallar($db, 'Accion no valida');
    }

    // ----- Regla de oro: el inventario nunca puede quedar negativo -----
    // REGLA PRINCIPAL: despues del cambio revisamos que ningun producto afectado haya quedado con existencia negativa
    $malo = existenciaNegativa($db, $ids);
    // si alguno quedo negativo se hace rollback y no se guarda nada
    if ($malo !== null) fallar($db, "Operacion rechazada: el producto $malo quedaria con existencia negativa");

    // todo esta bien: confirmamos los cambios en la base de datos
    $db->commit();
    responder(true, $texto);

// si hubo un error de base de datos tambien se cancela todo
} catch (PDOException $e) {
    fallar($db, 'Error en la base de datos');
}