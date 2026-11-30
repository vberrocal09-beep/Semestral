<?php
// conexion.php: aqui nos conectamos a la base de datos MySQL.
// Todos los demas archivos php hacen require de este y asi pueden usar la variable $db.
// 1) Datos de InfinityFree: panel > MySQL Databases (cambiar por los suyos)
$host = '';                  // MySQL Hostname
// nombre de la base de datos donde estan las tablas del inventario
$base = '';                  // nombre de la base de datos
// usuario de MySQL con el que entramos a esa base
$user = '';                  // usuario MySQL
// clave de ese usuario (ojo: no conviene subir este archivo a un repositorio publico)
$pass = '';                    // clave MySQL

// 2) Crear la conexion con PDO (permite consultas preparadas = seguras)
// intentamos conectar; si algo sale mal se va al catch de abajo
try {
    // PDO es la forma de conectarse a MySQL desde PHP. El texto lleva el host, la base y el charset utf8mb4 para que se vean bien las tildes y la ñ
    $db = new PDO("mysql:host=$host;dbname=$base;charset=utf8mb4", $user, $pass, [
        // hace que PDO lance excepciones cuando una consulta falle, asi las podemos atrapar con try/catch
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,  // mostrar errores
        // cada fila que traiga una consulta viene como arreglo asociativo (se accede por el nombre de la columna)
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,        // filas como arreglo
    ]);
// aqui cae si no se pudo conectar (clave mala, servidor caido, etc.)
} catch (PDOException $e) {
    // Si falla, respondemos en JSON para que el JavaScript lo pueda mostrar
    // 500 = error del servidor, asi el fetch del JavaScript se entera de que hubo un problema
    http_response_code(500);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['error' => 'No se pudo conectar a la base de datos']);
    // paramos todo el script porque sin base de datos no se puede hacer nada mas
    exit;
}
