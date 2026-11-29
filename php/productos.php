<?php
/* ==========================================================
   productos.php  -  API del mantenimiento de PRODUCTOS (CRUD)
   GET                -> lista todos los productos
   POST accion=crear / modificar / eliminar  (datos en JSON)
   id_producto es AUTO_INCREMENT: al crear NO se envia, la base lo genera.
   PATRON: clientes.php y proveedores.php se hacen copiando este archivo.
   ========================================================== */
require 'conexion.php';                        // trae $db
require 'eliminar.php';                        // trae eliminar_y_guardar()
header('Content-Type: application/json; charset=utf-8');

// Respuesta rapida: {ok: true/false, mensaje: "..."}
function responder($ok, $mensaje) {
    echo json_encode(['ok' => $ok, 'mensaje' => $mensaje]);
    exit;
}

// ---------- LISTAR (READ) ----------
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    echo json_encode($db->query("SELECT * FROM productos ORDER BY id_producto")->fetchAll());
    exit;
}

// ---------- Leer los datos que envia el JavaScript ----------
$d = json_decode(file_get_contents('php://input'), true) ?? [];
$accion      = $d['accion'] ?? '';
$id_producto = (int)($d['id_producto'] ?? 0);   // solo viene al modificar / eliminar

try {
    // ---------- ELIMINAR (DELETE) ----------
    if ($accion === 'eliminar') {
        if ($id_producto <= 0) responder(false, 'Producto no valido');
        // Copia el producto a productos_eliminados y lo borra de productos
        if (!eliminar_y_guardar($db, 'productos', 'id_producto', $id_producto)) {
            responder(false, 'El producto no existe');
        }
        responder(true, 'Producto eliminado');
    }

    // ---------- Validaciones del servidor (crear y modificar) ----------
    $descripcion = trim($d['descripcion'] ?? '');
    $unidad      = trim($d['unidad'] ?? '');
    if ($descripcion === '' || $unidad === '') {
        responder(false, 'Descripcion y unidad son obligatorias');
    }
    $datos = [$descripcion, trim($d['marca'] ?? ''), $unidad, (float)($d['costo'] ?? 0),
              (float)($d['precio'] ?? 0), empty($d['itbms']) ? 0 : 1, trim($d['comentario'] ?? '')];

    // ---------- CREAR (CREATE) ----------
    if ($accion === 'crear') {
        $db->prepare("INSERT INTO productos (descripcion, marca, unidad, costo, precio, itbms, comentario)
                      VALUES (?,?,?,?,?,?,?)")->execute($datos);
        responder(true, 'Producto creado con ID ' . $db->lastInsertId());
    }

    // ---------- MODIFICAR (UPDATE) ----------
    if ($accion === 'modificar') {
        if ($id_producto <= 0) responder(false, 'Producto no valido');
        $db->prepare("UPDATE productos SET descripcion=?, marca=?, unidad=?, costo=?, precio=?, itbms=?, comentario=?
                      WHERE id_producto = ?")->execute([...$datos, $id_producto]);
        responder(true, 'Producto actualizado');
    }
    responder(false, 'Accion no valida');

} catch (PDOException $e) {
    // 1451 = el producto ya tiene movimientos
    $cod = $e->errorInfo[1] ?? 0;
    if ($cod == 1451) responder(false, 'No se puede eliminar: el producto tiene movimientos registrados');
    responder(false, 'Error en la base de datos');
}