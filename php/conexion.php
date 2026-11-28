<?php
// 1) Datos de InfinityFree: panel > MySQL Databases (cambiar por los suyos)
$host = '';                  // MySQL Hostname
$base = '';                  // nombre de la base de datos
$user = '';                  // usuario MySQL
$pass = '';                  // clave MySQL

// 2) Crear la conexion con PDO (permite consultas preparadas = seguras)
try {
    $db = new PDO("mysql:host=$host;dbname=$base;charset=utf8mb4", $user, $pass, [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,  // mostrar errores
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,        // filas como arreglo
    ]);
} catch (PDOException $e) {
    // Si falla, respondemos en JSON para que el JavaScript lo pueda mostrar
    http_response_code(500);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['error' => 'No se pudo conectar a la base de datos']);
    exit;
}
