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
function eliminar_y_guardar($db, $tabla, $llave, $id) {

    // Columnas de la tabla original, ej: "id_cliente, nombre, telefono, ..."
    $columnas = implode(', ', $db->query("SHOW COLUMNS FROM $tabla")->fetchAll(PDO::FETCH_COLUMN));

    // Si el archivo que nos llamo ya abrio una transaccion, la respetamos
    $propia = !$db->inTransaction();
    if ($propia) $db->beginTransaction();

    try {
        // 1) Copiar el registro a la tabla de eliminados
        $copia = $db->prepare("INSERT INTO {$tabla}_eliminados ($columnas)
                               SELECT $columnas FROM $tabla WHERE $llave = ?");
        $copia->execute([$id]);

        if ($copia->rowCount() === 0) {            // no habia nada que copiar
            if ($propia) $db->rollBack();
            return false;
        }

        // 2) Borrarlo de la tabla original
        $db->prepare("DELETE FROM $tabla WHERE $llave = ?")->execute([$id]);

        if ($propia) $db->commit();
        return true;

    } catch (PDOException $e) {
        if ($propia) $db->rollBack();              // deshacer la copia
        throw $e;                                  // el archivo que nos llamo muestra el mensaje
    }
}