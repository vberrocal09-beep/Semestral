<?php
/* ==========================================================
   productos.php  -  API del mantenimiento de PRODUCTOS (CRUD)
   GET                -> lista todos los productos
   POST accion=crear / modificar / eliminar  (datos en JSON)
   id_producto es AUTO_INCREMENT: al crear NO se envia, la base lo genera.
   PATRON: clientes.php y proveedores.php se hacen copiando este archivo.
   ========================================================== */
// traemos la conexion a la base de datos (la variable $db)
require 'conexion.php';                        // trae $db
// traemos la funcion que elimina guardando una copia del registro
require 'eliminar.php';                        // trae eliminar_y_guardar()
// avisamos al navegador que la respuesta es JSON
header('Content-Type: application/json; charset=utf-8');

// Respuesta rapida: {ok: true/false, mensaje: "..."}
// arma la respuesta {ok, mensaje} y corta la ejecucion
function responder($ok, $mensaje) {
    // json_encode pasa el arreglo de PHP a texto JSON
    echo json_encode(['ok' => $ok, 'mensaje' => $mensaje]);
    // terminamos aqui para que no se ejecute nada mas
    exit;
}

// ---------- LISTAR (READ) ----------
// si es GET solo quieren leer, devolvemos todos los productos
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    // query ejecuta el SELECT, fetchAll trae las filas y json_encode las convierte a JSON
    echo json_encode($db->query("SELECT * FROM productos ORDER BY id_producto")->fetchAll());
    // cortamos aqui para que el GET no pase a la parte de escritura
    exit;
}

// ---------- Leer los datos que envia el JavaScript ----------
// leemos el JSON que manda el JavaScript (php://input es el cuerpo de la peticion)
$d = json_decode(file_get_contents('php://input'), true) ?? [];
// la accion puede ser crear, modificar o eliminar
$accion      = $d['accion'] ?? '';
// (int) lo convierte a entero; si no viene queda en 0
$id_producto = (int)($d['id_producto'] ?? 0);   // solo viene al modificar / eliminar

// dentro del try va lo que puede fallar en la base de datos
try {
    // ---------- ELIMINAR (DELETE) ----------
    if ($accion === 'eliminar') {
        // un id de 0 o menos no puede ser de un producto real
        if ($id_producto <= 0) responder(false, 'Producto no valido');
        // Copia el producto a productos_eliminados y lo borra de productos
        // copia el producto a productos_eliminados y despues lo borra de productos
        if (!eliminar_y_guardar($db, 'productos', 'id_producto', $id_producto)) {
            // false significa que ese id no esta en la tabla
            responder(false, 'El producto no existe');
        }
        responder(true, 'Producto eliminado');
    }

    // ---------- Validaciones del servidor (crear y modificar) ----------
    // trim quita espacios sobrantes al inicio y al final
    $descripcion = trim($d['descripcion'] ?? '');
    // la unidad (Unidad, Caja, Libra, etc.)
    $unidad      = trim($d['unidad'] ?? '');
    // validacion: descripcion y unidad son obligatorias
    if ($descripcion === '' || $unidad === '') {
        responder(false, 'Descripcion y unidad son obligatorias');
    }
    // arreglo con los datos en el orden de las columnas.
    // (float) convierte costo y precio a decimal; para itbms, si no viene marcado se guarda 0 y si viene se guarda 1
    $datos = [$descripcion, trim($d['marca'] ?? ''), $unidad, (float)($d['costo'] ?? 0),
              (float)($d['precio'] ?? 0), empty($d['itbms']) ? 0 : 1, trim($d['comentario'] ?? '')];

    // ---------- CREAR (CREATE) ----------
    if ($accion === 'crear') {
        // consulta preparada: los ? se llenan con $datos (no se manda el id porque es AUTO_INCREMENT)
        $db->prepare("INSERT INTO productos (descripcion, marca, unidad, costo, precio, itbms, comentario)
                      VALUES (?,?,?,?,?,?,?)")->execute($datos);
        // lastInsertId devuelve el id que la base le asigno al producto nuevo
        responder(true, 'Producto creado con ID ' . $db->lastInsertId());
    }

    // ---------- MODIFICAR (UPDATE) ----------
    if ($accion === 'modificar') {
        // para modificar si o si necesitamos el id del producto
        if ($id_producto <= 0) responder(false, 'Producto no valido');
        // actualiza el producto con ese id; el id va al final porque es el ultimo ?
        $db->prepare("UPDATE productos SET descripcion=?, marca=?, unidad=?, costo=?, precio=?, itbms=?, comentario=?
                      WHERE id_producto = ?")->execute([...$datos, $id_producto]);
        responder(true, 'Producto actualizado');
    }
    // si la accion no fue ninguna de las anteriores
    responder(false, 'Accion no valida');

// aqui caen los errores de la base de datos
} catch (PDOException $e) {
    // 1451 = el producto ya tiene movimientos
    // codigo de error de MySQL (0 si no hay)
    $cod = $e->errorInfo[1] ?? 0;
    // error 1451: no se puede borrar un producto que ya tiene movimientos (llave foranea)
    if ($cod == 1451) responder(false, 'No se puede eliminar: el producto tiene movimientos registrados');
    // cualquier otro error: mensaje general
    responder(false, 'Error en la base de datos');
}