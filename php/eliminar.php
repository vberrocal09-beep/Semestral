<?php
/* ==========================================================
   eliminar.php  -  Eliminar guardando una copia
   Lo usan productos.php, clientes.php, proveedores.php y movimientos.php.

   eliminar_y_guardar($db, 'productos', 'id_producto', 5);
     1) copia el registro a  productos_eliminados
        (la fecha y el usuario se llenan solos)
     2) lo borra de  productos
   Si algo falla, no se hace NADA (ni la copia ni el borrado).
   Devuelve true si lo elimino, false si el registro no existe.
   ========================================================== */
// recibe la conexion ($db), el nombre de la tabla, el nombre de la columna llave y el id del registro a eliminar
function eliminar_y_guardar($db, $tabla, $llave, $id) {

    // Columnas de la tabla original, ej: "id_cliente, nombre, telefono, ..."
    // SHOW COLUMNS nos da los nombres de todas las columnas de la tabla y con implode los unimos separados por coma.
    // Asi la misma funcion sirve para productos, clientes, proveedores y movimientos
    $columnas = implode(', ', $db->query("SHOW COLUMNS FROM $tabla")->fetchAll(PDO::FETCH_COLUMN));

    // Si el archivo que nos llamo ya abrio una transaccion, la respetamos
    // si ya hay una transaccion abierta (como pasa en movimientos.php) no abrimos otra.
    // $propia guarda si la transaccion la abrimos nosotros o no
    $propia = !$db->inTransaction();
    // una transaccion hace que la copia y el borrado se guarden juntos, o que no se guarde ninguno
    if ($propia) $db->beginTransaction();

    // todo lo que puede fallar va dentro del try
    try {
        // 1) Copiar el registro a la tabla de eliminados
        // consulta preparada (usa ? en vez de pegar el id) para evitar inyeccion SQL.
        // Copia el registro a la tabla con el mismo nombre mas _eliminados
        $copia = $db->prepare("INSERT INTO {$tabla}_eliminados ($columnas)
                               SELECT $columnas FROM $tabla WHERE $llave = ?");
        // ejecutamos la copia mandando el id en lugar del ?
        $copia->execute([$id]);

        // rowCount dice cuantas filas se copiaron; si fue 0 es porque ese id no existe
        if ($copia->rowCount() === 0) {            // no habia nada que copiar
            // cancelamos la transaccion porque no se hizo nada
            if ($propia) $db->rollBack();
            // devolvemos false para que el archivo que nos llamo avise que el registro no existe
            return false;
        }

        // 2) Borrarlo de la tabla original
        // ahora si borramos el registro de la tabla original
        $db->prepare("DELETE FROM $tabla WHERE $llave = ?")->execute([$id]);

        // confirmamos los cambios (solo si la transaccion es nuestra)
        if ($propia) $db->commit();
        // todo salio bien
        return true;

    // si algo fallo (por ejemplo una llave foranea) se deshace todo
    } catch (PDOException $e) {
        if ($propia) $db->rollBack();              // deshacer la copia
        // volvemos a lanzar el error para que lo maneje el archivo que llamo esta funcion
        throw $e;                                  // el archivo que nos llamo muestra el mensaje
    }
}