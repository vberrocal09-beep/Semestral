<?php
// proveedores.php: es el API (PHP) del mantenimiento de PROVEEDORES. El JavaScript le manda peticiones con fetch y este responde siempre en formato JSON.
/* ==========================================================
   proveedores.php  -  API del mantenimiento de PROVEEDORES (CRUD)
   GET                -> lista todos los proveedores
   POST accion=crear / modificar / eliminar  (datos en JSON)
   Mismo patron que productos.php; la llave es id_proveedor (autonumerico).
   ========================================================== */
// traemos la conexion a la base de datos (la variable $db)
require 'conexion.php';                        // trae $db
// traemos la funcion que elimina guardando una copia del registro
require 'eliminar.php';                        // trae eliminar_y_guardar()
// avisamos al navegador que lo que devolvemos es JSON y no una pagina HTML
header('Content-Type: application/json; charset=utf-8');

// Respuesta rapida: {ok: true/false, mensaje: "..."}
// funcion para no repetir codigo: arma la respuesta y corta la ejecucion
function responder($ok, $mensaje) {
    // json_encode convierte el arreglo de PHP en texto JSON que el JavaScript puede leer
    echo json_encode(['ok' => $ok, 'mensaje' => $mensaje]);
    // terminamos aqui para que no se ejecute nada mas despues de responder
    exit;
}

// ---------- LISTAR (READ) ----------
// si la peticion es GET solo quieren leer, entonces devolvemos la lista completa
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    // query ejecuta el SELECT, fetchAll trae todas las filas y json_encode las pasa a JSON
    echo json_encode($db->query("SELECT * FROM proveedores ORDER BY id_proveedor")->fetchAll());
    // cortamos aqui para que el GET no siga hacia la parte de escritura
    exit;
}

// ---------- Leer los datos que envia el JavaScript ----------
// el JavaScript manda los datos como JSON en el cuerpo de la peticion.
// php://input es donde se leen y json_decode los convierte en arreglo (si no llega nada queda vacio)
$d = json_decode(file_get_contents('php://input'), true) ?? [];
// la accion puede ser crear, modificar o eliminar
$accion = $d['accion'] ?? '';
// id del proveedor (solo viene al modificar o eliminar); (int) lo convierte a numero entero
$id     = (int)($d['id_proveedor'] ?? 0);

// todo va dentro de un try para atrapar los errores de la base de datos
try {
    // ---------- ELIMINAR (DELETE) ----------
    if ($accion === 'eliminar') {
        // Copia el proveedor a proveedores_eliminados y lo borra de proveedores
        // llamamos la funcion que copia el registro a la tabla de eliminados y despues lo borra
        if (!eliminar_y_guardar($db, 'proveedores', 'id_proveedor', $id)) {
            // si devolvio false es porque ese id no esta en la tabla
            responder(false, 'El proveedor no existe');
        }
        // todo bien, le avisamos al JavaScript
        responder(true, 'Proveedor eliminado');
    }

    // ---------- Validaciones del servidor (crear y modificar) ----------
    // reglas de validacion del servidor: cada campo tiene su patron (expresion regular) y el mensaje de error si no lo cumple.
    // Aunque el JavaScript ya valida, aqui se vuelve a validar porque nunca hay que confiar solo en lo que manda el navegador
    $reglas = [
        // nombre: letras, numeros y unos pocos simbolos permitidos
        'nombre'     => ['/^[\p{L}\d .,&#\'()-]+$/u',             'El nombre contiene caracteres no permitidos'],
        // telefono: 4 numeros, un guion y otros 4 numeros
        'telefono'   => ['/^\d{4}-\d{4}$/',                       'El teléfono debe tener el formato XXXX-XXXX'],
        // correo: solo caracteres validos de un correo (el formato completo se revisa mas abajo con filter_var)
        'correo'     => ['/^[a-zA-Z0-9@._+-]+$/',                 'El correo no tiene un formato valido'],
        // direccion: letras, numeros y simbolos comunes de una direccion
        'direccion'  => ['~^[\p{L}\d .,#/°()\'-]+$~u',            'La direccion contiene caracteres no permitidos'],
        // comentario: texto libre pero sin caracteres raros
        'comentario' => ['~^[\p{L}\d\s.,;:!?¿¡()\'"%&#/@+-]+$~u', 'El comentario contiene caracteres no permitidos'],
    ];

    // aqui guardamos los valores ya limpios
    $v = [];
    // recorremos cada regla: limpiamos el valor y si no esta vacio revisamos que cumpla el patron
    foreach ($reglas as $campo => [$patron, $error]) {
        // trim quita los espacios del inicio y del final
        $v[$campo] = trim($d[$campo] ?? '');
        // preg_match revisa el patron. Los campos vacios se saltan porque son opcionales (el nombre se revisa mas abajo)
        if ($v[$campo] !== '' && !preg_match($patron, $v[$campo])) {
            responder(false, $error);
        }
    }

    // el unico campo obligatorio es el nombre
    if ($v['nombre'] === '') {
        responder(false, 'El nombre es obligatorio');
    }
    // filter_var revisa que el correo tenga formato valido (algo@dominio.com), solo si escribieron uno
    if ($v['correo'] !== '' && !filter_var($v['correo'], FILTER_VALIDATE_EMAIL)) {
        responder(false, 'El correo no tiene un formato valido');
    }

    // los datos en el mismo orden de las columnas del INSERT y del UPDATE
    $datos = [$v['nombre'], $v['telefono'], $v['correo'], $v['direccion'], $v['comentario']];

    // ---------- CREAR (CREATE) ----------
    if ($accion === 'crear') {
        // consulta preparada: cada ? se reemplaza por un valor de $datos, asi evitamos la inyeccion SQL
        $db->prepare("INSERT INTO proveedores (nombre, telefono, correo, direccion, comentario)
                      VALUES (?,?,?,?,?)")->execute($datos);
        responder(true, 'Proveedor creado');
    }

    // ---------- MODIFICAR (UPDATE) ----------
    if ($accion === 'modificar') {
        // actualiza solo el registro con ese id. El id va al final porque es el ultimo ?; los ... abren el arreglo $datos y le agregan el id
        $db->prepare("UPDATE proveedores SET nombre=?, telefono=?, correo=?, direccion=?, comentario=?
                      WHERE id_proveedor = ?")->execute([...$datos, $id]);
        responder(true, 'Proveedor actualizado');
    }
    // si llego una accion que no es ninguna de las anteriores
    responder(false, 'Accion no valida');

// aqui caen los errores de la base de datos
} catch (PDOException $e) {
    // 1451 = el registro ya tiene movimientos
    // errorInfo[1] es el codigo de error de MySQL (si no existe usamos 0)
    $cod = $e->errorInfo[1] ?? 0;
    // el error 1451 pasa cuando se intenta borrar algo que ya tiene movimientos (llave foranea)
    if ($cod == 1451) responder(false, 'No se puede eliminar: el proveedor tiene movimientos registrados');
    // cualquier otro error: mensaje general para no mostrar detalles tecnicos
    responder(false, 'Error en la base de datos');
}