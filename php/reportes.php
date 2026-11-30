<?php
// reportes.php: devuelve en JSON los movimientos (con filtros por producto y fechas) o la existencia actual de los productos.
// Lo usa reportes.js
// traemos la conexion a la base de datos ($db)
require 'conexion.php';

// la respuesta es JSON
header('Content-Type: application/json; charset=utf-8');

// si algo falla cae en el catch del final
try {
    // aqui van las condiciones del WHERE que se vayan necesitando
    $filtros = [];
    // aqui van los valores de esas condiciones (para los ?)
    $params = [];

    // El selector envía el id_producto como "codigo" para conservar
    // el nombre del parámetro que ya usa reportes.js.
    // producto elegido en el filtro (si esta vacio son todos)
    $producto = trim($_GET['codigo'] ?? '');
    if ($producto !== '') {
        // si no es un numero entero no es un id valido: error 400 (peticion mala)
        if (!ctype_digit($producto)) {
            http_response_code(400);
            echo json_encode(['error' => 'El producto seleccionado no es válido.']);
            exit;
        }
        // agregamos la condicion del producto
        $filtros[] = 'm.id_producto = ?';
        $params[] = (int) $producto;
    }

    // con ?existencias=1 se devuelve la existencia actual y no los movimientos
    if (isset($_GET['existencias'])) {
        // une productos con la vista v_existencias; si hay un producto elegido se agrega su WHERE
        $sqlExistencia = 'SELECT p.id_producto, p.descripcion, v.existencia
                          FROM productos AS p
                          INNER JOIN v_existencias AS v ON v.id_producto = p.id_producto'
                          . ($producto !== '' ? ' WHERE p.id_producto = ?' : '')
                          . ' ORDER BY p.id_producto';
        $st = $db->prepare($sqlExistencia);
        // si hay producto se manda su id, si no se manda un arreglo vacio
        $st->execute($producto !== '' ? [(int) $producto] : []);
        // devolvemos la existencia en JSON (sin escapar tildes ni barras)
        echo json_encode($st->fetchAll(PDO::FETCH_ASSOC), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    // fecha inicial del filtro (opcional)
    $desde = trim($_GET['desde'] ?? '');
    if ($desde !== '') {
        // movimientos desde esa fecha, incluida
        $filtros[] = 'm.fecha >= ?';
        $params[] = $desde;
    }

    // fecha final del filtro (opcional)
    $hasta = trim($_GET['hasta'] ?? '');
    if ($hasta !== '') {
        // movimientos hasta esa fecha, incluida
        $filtros[] = 'm.fecha <= ?';
        $params[] = $hasta;
    }

    // si hay filtros los unimos con AND y armamos el WHERE; si no hay, queda vacio y trae todo
    $where = $filtros ? 'WHERE ' . implode(' AND ', $filtros) : '';
    // consulta principal del reporte: une cada movimiento con su producto y, si tiene, con su proveedor o cliente (LEFT JOIN).
    // COALESCE pone un guion si no hay proveedor ni cliente y un texto vacio si no hay comentario. Se ordena del mas reciente al mas viejo
    // total = cantidad por el valor unitario: en las ENTRADAS se usa el costo y en las SALIDAS el precio de venta.
    // Los AJUSTES no llevan total: como el CASE no tiene ELSE, para ellos el total queda en NULL (el JS lo muestra como un guion).
    // El COALESCE pone 0 si el producto no tiene costo o precio, y ROUND deja el resultado con 2 decimales
    $sql = "SELECT
                m.id_movimiento,
                m.tipo,
                m.id_producto AS codigo,
                p.descripcion AS producto,
                m.cantidad,
                CASE m.tipo
                    WHEN 'ENTRADA' THEN ROUND(m.cantidad * COALESCE(p.costo, 0), 2)
                    WHEN 'SALIDA'  THEN ROUND(m.cantidad * COALESCE(p.precio, 0), 2)
                END AS total,
                m.fecha,
                COALESCE(pr.nombre, c.nombre, '-') AS tercero,
                COALESCE(m.comentario, '') AS comentario
            FROM movimientos AS m
            INNER JOIN productos AS p ON p.id_producto = m.id_producto
            LEFT JOIN proveedores AS pr ON pr.id_proveedor = m.id_proveedor
            LEFT JOIN clientes AS c ON c.id_cliente = m.id_cliente
            $where
            ORDER BY m.fecha DESC, m.id_movimiento DESC";

    $st = $db->prepare($sql);
    // ejecutamos mandando los valores de los filtros
    $st->execute($params);
    echo json_encode($st->fetchAll(PDO::FETCH_ASSOC), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
// cualquier error devuelve codigo 500 con un mensaje
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode(['error' => 'No se pudo consultar el reporte.']);
}