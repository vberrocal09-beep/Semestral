<?php
require 'conexion.php';

header('Content-Type: application/json; charset=utf-8');

try {
    $filtros = [];
    $params = [];

    // El selector envía el id_producto como "codigo" para conservar
    // el nombre del parámetro que ya usa reportes.js.
    $producto = trim($_GET['codigo'] ?? '');
    if ($producto !== '') {
        if (!ctype_digit($producto)) {
            http_response_code(400);
            echo json_encode(['error' => 'El producto seleccionado no es válido.']);
            exit;
        }
        $filtros[] = 'm.id_producto = ?';
        $params[] = (int) $producto;
    }

    $desde = trim($_GET['desde'] ?? '');
    if ($desde !== '') {
        $filtros[] = 'm.fecha >= ?';
        $params[] = $desde;
    }

    $hasta = trim($_GET['hasta'] ?? '');
    if ($hasta !== '') {
        $filtros[] = 'm.fecha <= ?';
        $params[] = $hasta;
    }

    $where = $filtros ? 'WHERE ' . implode(' AND ', $filtros) : '';
    $sql = "SELECT
                m.id_movimiento,
                m.tipo,
                m.id_producto AS codigo,
                p.descripcion AS producto,
                m.cantidad,
                CASE m.tipo WHEN 'ENTRADA' THEN m.cantidad * p.costo WHEN 'SALIDA' THEN m.cantidad * p.precio ELSE NULL END AS total,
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
    $st->execute($params);
    echo json_encode($st->fetchAll(PDO::FETCH_ASSOC), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode(['error' => 'No se pudo consultar el reporte.']);
}