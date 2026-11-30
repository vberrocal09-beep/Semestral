<?php
/* ==========================================================
   dashboard.php  -  Devuelve en JSON los datos del dashboard
   Lo consume js/dashboard.js con fetch()
   Usa las columnas reales de la base: id_producto (no "codigo")
   y la vista v_existencias (id_producto, descripcion, marca,
   unidad, existencia).
   ========================================================== */
require 'conexion.php';                       // trae la variable $db
header('Content-Type: application/json; charset=utf-8');
date_default_timezone_set('America/Panama');  // el servidor esta en UTC: "este mes" debe ser hora de Panama

try {
    // Rango del mes actual: [primer dia, primer dia del mes siguiente)
    $ini = date('Y-m-01');
    $fin = date('Y-m-01', strtotime('+1 month', strtotime($ini)));

    // Conteos generales
    $productos    = (int)$db->query("SELECT COUNT(*) FROM productos")->fetchColumn();
    $clientes     = (int)$db->query("SELECT COUNT(*) FROM clientes")->fetchColumn();
    $proveedores  = (int)$db->query("SELECT COUNT(*) FROM proveedores")->fetchColumn();
    $movimientos  = (int)$db->query("SELECT COUNT(*) FROM movimientos")->fetchColumn();

    // Existencia total (suma de la vista v_existencias) y productos agotados
    $existencia = (int)$db->query("SELECT COALESCE(SUM(existencia),0) FROM v_existencias")->fetchColumn();
    $agotados   = (int)$db->query("SELECT COUNT(*) FROM v_existencias WHERE existencia <= 0")->fetchColumn();

    // Unidades movidas en el mes actual, agrupadas por tipo
    $st = $db->prepare("SELECT tipo, COALESCE(SUM(cantidad),0) AS total
                        FROM movimientos
                        WHERE fecha >= ? AND fecha < ?
                        GROUP BY tipo");
    $st->execute([$ini, $fin]);
    $mes = ['ENTRADA' => 0, 'SALIDA' => 0, 'AJUSTE+' => 0, 'AJUSTE-' => 0];
    foreach ($st->fetchAll() as $f) $mes[$f['tipo']] = (int)$f['total'];

    // Productos con poca existencia (5 o menos)
    $bajo = $db->query("SELECT id_producto, descripcion, existencia FROM v_existencias
                        WHERE existencia <= 5 ORDER BY existencia, descripcion LIMIT 6")->fetchAll();

    // Existencia de cada producto
    $existencias = $db->query("SELECT id_producto, descripcion, marca, unidad, existencia
                               FROM v_existencias ORDER BY descripcion")->fetchAll();

    // Ultimos movimientos
    $ultimos = $db->query("SELECT m.fecha, m.tipo, p.descripcion AS producto, m.cantidad, m.comentario
                           FROM movimientos m
                           INNER JOIN productos p ON p.id_producto = m.id_producto
                           ORDER BY m.fecha DESC, m.id_movimiento DESC LIMIT 8")->fetchAll();

    echo json_encode([
        'productos'    => $productos,
        'clientes'     => $clientes,
        'proveedores'  => $proveedores,
        'movimientos'  => $movimientos,
        'existencia'   => $existencia,
        'agotados'     => $agotados,
        'entradas'     => $mes['ENTRADA'],
        'salidas'      => $mes['SALIDA'],
        'ajustes'      => $mes['AJUSTE+'] - $mes['AJUSTE-'],   // efecto neto de los ajustes del mes
        'bajo'         => $bajo,
        'existencias'  => $existencias,
        'ultimos'      => $ultimos,
    ], JSON_UNESCAPED_UNICODE);

} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode(['error' => 'No se pudieron consultar los datos del dashboard']);
}
