<?php
/* ==========================================================
   dashboard.php  -  Devuelve en JSON los datos del dashboard
   Lo consume js/dashboard.js con fetch()
   Usa las columnas reales de la base: id_producto (no "codigo")
   y la vista v_existencias (id_producto, descripcion, marca,
   unidad, existencia).
   ========================================================== */
// conexion a la base de datos ($db)
require 'conexion.php';                       // trae la variable $db
// la respuesta va a ser JSON
header('Content-Type: application/json; charset=utf-8');
date_default_timezone_set('America/Panama');  // el servidor esta en UTC: "este mes" debe ser hora de Panama

// si cualquier consulta falla se va al catch del final
try {
    // Rango del mes actual: [primer dia, primer dia del mes siguiente)
    // primer dia del mes actual (por ejemplo 2026-11-01)
    $ini = date('Y-m-01');
    // primer dia del mes siguiente. strtotime con +1 month suma un mes. El rango del mes es desde $ini hasta antes de $fin
    $fin = date('Y-m-01', strtotime('+1 month', strtotime($ini)));

    // Si este mes todavia no tiene movimientos, usamos el mes del movimiento mas reciente.
    // Sin esto, entradas, salidas y ajustes salian en 0 cuando los movimientos eran de meses anteriores
    // contamos cuantos movimientos hay en el rango del mes actual
    $hayMes = $db->prepare("SELECT COUNT(*) FROM movimientos WHERE fecha >= ? AND fecha < ?");
    $hayMes->execute([$ini, $fin]);
    // si no hay ninguno buscamos la fecha del ultimo movimiento registrado (MAX da la mas reciente, o NULL si no hay movimientos)
    if ((int)$hayMes->fetchColumn() === 0) {
        $ultima = $db->query("SELECT MAX(fecha) FROM movimientos")->fetchColumn();
        // si existe, recalculamos el rango con el mes de esa fecha
        if ($ultima) {
            $ini = date('Y-m-01', strtotime($ultima));
            $fin = date('Y-m-01', strtotime('+1 month', strtotime($ini)));
        }
    }

    // Conteos generales
    // COUNT(*) cuenta las filas de cada tabla; fetchColumn trae ese unico valor y (int) lo vuelve numero
    $productos    = (int)$db->query("SELECT COUNT(*) FROM productos")->fetchColumn();
    $clientes     = (int)$db->query("SELECT COUNT(*) FROM clientes")->fetchColumn();
    $proveedores  = (int)$db->query("SELECT COUNT(*) FROM proveedores")->fetchColumn();
    $movimientos  = (int)$db->query("SELECT COUNT(*) FROM movimientos")->fetchColumn();

    // Existencia total (suma de la vista v_existencias) y productos agotados
    // suma de la existencia de todos los productos (v_existencias es una vista que ya calcula entradas, salidas y ajustes). COALESCE pone 0 si la suma da NULL
    $existencia = (int)$db->query("SELECT COALESCE(SUM(existencia),0) FROM v_existencias")->fetchColumn();
    // cuantos productos tienen existencia de 0 o menos
    $agotados   = (int)$db->query("SELECT COUNT(*) FROM v_existencias WHERE existencia <= 0")->fetchColumn();

    // Unidades movidas en el mes actual, agrupadas por tipo
    // suma las cantidades de los movimientos de este mes, agrupadas por tipo (entrada, salida, ajuste+ y ajuste-)
    $st = $db->prepare("SELECT tipo, COALESCE(SUM(cantidad),0) AS total
                        FROM movimientos
                        WHERE fecha >= ? AND fecha < ?
                        GROUP BY tipo");
    // ejecutamos mandando las dos fechas del rango en lugar de los ?
    $st->execute([$ini, $fin]);
    // arreglo con 0 en cada tipo, por si ese tipo no tuvo movimientos este mes
    $mes = ['ENTRADA' => 0, 'SALIDA' => 0, 'AJUSTE+' => 0, 'AJUSTE-' => 0];
    // por cada fila que devolvio la consulta ponemos el total en su tipo
    foreach ($st->fetchAll() as $f) $mes[$f['tipo']] = (int)$f['total'];

    // Productos con poca existencia (5 o menos)
    // los productos con 5 o menos unidades, de menor a mayor, maximo 6 (para la lista de poco stock)
    $bajo = $db->query("SELECT id_producto, descripcion, existencia FROM v_existencias
                        WHERE existencia <= 5 ORDER BY existencia, descripcion LIMIT 6")->fetchAll();

    // Existencia de cada producto
    // existencia de todos los productos ordenados por descripcion (tabla de abajo del dashboard)
    $existencias = $db->query("SELECT id_producto, descripcion, marca, unidad, existencia
                               FROM v_existencias ORDER BY descripcion")->fetchAll();

    // Ultimos movimientos
    // los ultimos 8 movimientos. INNER JOIN une cada movimiento con su producto para poder mostrar el nombre
    $ultimos = $db->query("SELECT m.fecha, m.tipo, p.descripcion AS producto, m.cantidad, m.comentario
                           FROM movimientos m
                           INNER JOIN productos p ON p.id_producto = m.id_producto
                           ORDER BY m.fecha DESC, m.id_movimiento DESC LIMIT 8")->fetchAll();

    // armamos un solo JSON con todos los datos para que el dashboard.js los pinte
    echo json_encode([
        'productos'    => $productos,
        'clientes'     => $clientes,
        'proveedores'  => $proveedores,
        'movimientos'  => $movimientos,
        'existencia'   => $existencia,
        'agotados'     => $agotados,
        'entradas'     => $mes['ENTRADA'],
        'salidas'      => $mes['SALIDA'],
        // los ajustes se muestran como un solo numero: los positivos menos los negativos
        'ajustes'      => $mes['AJUSTE+'] - $mes['AJUSTE-'],   // efecto neto de los ajustes del mes
        // mes al que corresponden entradas, salidas y ajustes (AAAA-MM), por si el dashboard quiere mostrarlo
        'periodo'      => substr($ini, 0, 7),
        'bajo'         => $bajo,
        'existencias'  => $existencias,
        'ultimos'      => $ultimos,
    // JSON_UNESCAPED_UNICODE evita que las tildes y la ñ salgan como codigos raros
    ], JSON_UNESCAPED_UNICODE);

// si algo fallo respondemos con error 500 y un mensaje
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode(['error' => 'No se pudieron consultar los datos del dashboard']);
}