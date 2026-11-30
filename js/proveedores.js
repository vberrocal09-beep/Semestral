/* ==========================================================
   proveedores.js  -  Logica de la pantalla de Proveedores
   Mismo patron que productos.js: cargar lista -> pintar tabla ->
   formulario (crear / modificar) -> eliminar.
   ========================================================== */
// ruta del php que atiende proveedores (sube una carpeta porque este js se usa desde la carpeta paginas)
const API = '../php/proveedores.php';
// ids de los inputs del formulario. Sirven para leerlos y llenarlos con un solo ciclo en vez de uno por uno
const CAMPOS = ['nombre', 'telefono', 'correo', 'direccion', 'comentario'];
// atajo para no escribir document.getElementById todo el tiempo
const $ = (id) => document.getElementById(id);
// cambia los caracteres especiales (& < > comillas) por sus codigos HTML.
// Asi lo que venga de la base de datos se muestra como texto y no se ejecuta como codigo (evita ataques XSS)
const limpiar = (t) => String(t ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let lista = [];          // copia local de la lista (para editar sin volver a pedirla)
let idActual = null;     // null = creando | numero = modificando ese registro

// Muestra un mensaje de exito o error
function avisar(texto, ok) {
  // escribimos el texto en el parrafo de mensajes
  $('mensaje').textContent = texto;
  // si ok es false se usa la clase mal (rojo), si no la clase bien (verde)
  $('mensaje').className = 'mensaje ' + (ok === false ? 'mal' : 'bien');
}

// Habla con el PHP: sin datos = leer (GET) | con datos = crear / modificar / eliminar (POST)
async function pedir(datos) {
  // si no mandamos datos hace un GET normal. Si mandamos datos (datos && {...}) hace un POST con los datos convertidos a JSON
  const r = await fetch(API, datos && {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(datos)
  });
  // convertimos la respuesta del servidor de JSON a un objeto de JavaScript
  return r.json();
}

// LEER: pide la lista al servidor y la dibuja en la tabla
async function cargar() {
  // pedimos la lista al PHP (sin datos = GET) y la guardamos en la variable
  lista = await pedir();
  // si hay registros dibujamos una fila por cada uno, si no mostramos un mensaje de tabla vacia
  $('tabla').innerHTML = lista.length
    // por cada registro armamos un <tr> con sus datos. limpiar protege el texto y los botones guardan la accion y el id en data-accion y data-id
    ? lista.map((r) => `<tr>
        <td>${r.id_proveedor}</td><td>${limpiar(r.nombre)}</td>
        <td>${limpiar(r.telefono)}</td><td>${limpiar(r.correo)}</td>
        <td>${limpiar(r.direccion)}</td><td>${limpiar(r.comentario)}</td>
        <td class="acciones">
          <button data-accion="editar" data-id="${r.id_proveedor}" class="editar">Editar</button>
          <button data-accion="eliminar" data-id="${r.id_proveedor}" class="peligro">Eliminar</button>
        </td></tr>`).join('')
    // mensaje cuando no hay registros (colspan hace que ocupe todas las columnas)
    : '<tr><td colspan="7" class="vacio">Aún no hay proveedores. Complete el formulario para crear el primero.</td></tr>';
}

// Deja el formulario limpio y en modo "crear"
function limpiarFormulario() {
  // vacia todos los campos del formulario
  $('formulario').reset();
  // null significa que volvemos al modo crear
  idActual = null;
  // el titulo del formulario vuelve a decir Nuevo
  $('titulo-form').textContent = 'Nuevo proveedor';
}

// GUARDAR (crear o modificar) con validaciones del lado del navegador
$('formulario').addEventListener('submit', async (e) => {
  // evita que el formulario recargue la pagina al enviarse
  e.preventDefault();
  // armamos lo que se manda al PHP: si hay idActual la accion es modificar, si no crear
  const datos = { accion: idActual ? 'modificar' : 'crear', id_proveedor: idActual };
  // leemos cada input por su id y guardamos su valor en datos (trim quita espacios sobrantes)
  CAMPOS.forEach((c) => (datos[c] = $(c).value.trim()));

  // validacion: el nombre es obligatorio
  if (!datos.nombre) return avisar('El nombre es obligatorio.', false);
  // validacion: si escribieron correo debe tener formato algo@dominio.com (expresion regular)
  if (datos.correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(datos.correo)) return avisar('El correo no tiene un formato válido.', false);

  // intentamos guardar
  try {
    // mandamos los datos al servidor y esperamos su respuesta
    const r = await pedir(datos);
    // mostramos el mensaje que mando el servidor
    avisar(r.mensaje, r.ok);
    // si se guardo bien limpiamos el formulario y volvemos a cargar la tabla
    if (r.ok) { limpiarFormulario(); cargar(); }
  // si falla la peticion (por ejemplo sin conexion) avisamos al usuario
  } catch {
    avisar('No se pudo contactar al servidor.', false);
  }
});

// Botones Editar / Eliminar de cada fila (un solo escuchador para toda la tabla)
$('tabla').addEventListener('click', async (e) => {
  // buscamos el boton al que le dieron click (el Editar o el Eliminar de cualquier fila)
  const boton = e.target.closest('button');
  // si el click no fue en un boton no hacemos nada
  if (!boton) return;
  // leemos la accion y el id que guardamos en los atributos data- del boton
  const { accion } = boton.dataset;
  // dataset devuelve texto, por eso lo pasamos a numero
  const id = Number(boton.dataset.id);

  // EDITAR: pasamos los datos de la fila al formulario
  if (accion === 'editar') {
    // buscamos en la lista que ya tenemos el registro con ese id (asi no se vuelve a pedir al servidor)
    const r = lista.find((x) => Number(x.id_proveedor) === id);
    // llenamos cada input con el valor guardado (?? '' pone vacio si el dato es null)
    CAMPOS.forEach((c) => ($(c).value = r[c] ?? ''));
    // guardamos el id para que al guardar se haga modificar y no crear
    idActual = id;
    // cambiamos el titulo para que se note que estamos modificando
    $('titulo-form').textContent = 'Modificar proveedor #' + id;
    // ponemos el cursor en el primer campo
    $('nombre').focus();
  }

  // ELIMINAR: confirm le pregunta al usuario antes de borrar (si dice cancelar no se hace nada)
  if (accion === 'eliminar' && confirm('¿Eliminar el proveedor #' + id + '?')) {
    // intentamos eliminar
    try {
      // mandamos la accion eliminar junto con el id
      const r = await pedir({ accion, id_proveedor: id });
      avisar(r.mensaje, r.ok);
      // recargamos la tabla para que desaparezca la fila eliminada
      if (r.ok) cargar();
    // si falla la peticion avisamos
    } catch {
      avisar('No se pudo contactar al servidor.', false);
    }
  }
});

// boton Cancelar: limpia el formulario y vuelve al modo crear
$('cancelar').addEventListener('click', limpiarFormulario);
// al abrir la pagina cargamos la lista; si falla mostramos el error
cargar().catch(() => avisar('No se pudo cargar la lista. Revise la conexión.', false));

//validacion del nombre 
$('nombre').addEventListener('input', () => {
  // se borra todo lo que no sea letra (\p{L} incluye tildes y la ñ), numero o uno de los simbolos permitidos.
  // El flag u activa unicode y g reemplaza todas las coincidencias
  $('nombre').value = $('nombre').value.replace(/[^\p{L}\d .,&#'()-]/gu, '');
});

//validacion del numero de telefono y pone el - automaticamente luego de los primeros 4 numeros
$('telefono').addEventListener('input', () => {
  // dejamos solo numeros (\D es todo lo que no es digito) y cortamos en maximo 8 con slice
  const n = $('telefono').value.replace(/\D/g, '').slice(0, 8);
  // si hay mas de 4 numeros se agrega el guion solo, queda en formato XXXX-XXXX
  $('telefono').value = n.length > 4 ? n.slice(0, 4) + '-' + n.slice(4) : n;
});

//validacion del correo electronico
$('correo').addEventListener('input', () => {
  // solo se permiten letras, numeros y los simbolos @ . _ + -
  $('correo').value = $('correo').value.replace(/[^a-zA-Z0-9@._+-]/g, '');
});

//validacion de la direccion
$('direccion').addEventListener('input', () => {
  // solo letras, numeros y simbolos comunes de una direccion
  $('direccion').value = $('direccion').value.replace(/[^\p{L}\d .,#\/°()'-]/gu, '');
});

//validacion del comentario
$('comentario').addEventListener('input', () => {
  // letras, numeros, espacios y signos de puntuacion normales
  $('comentario').value = $('comentario').value.replace(/[^\p{L}\d\s.,;:!?¿¡()'"%&#\/@+-]/gu, '');
});

// para estos campos no se permite empezar con espacio ni dejar dos espacios seguidos
['nombre', 'direccion', 'comentario'].forEach((id) => $(id).addEventListener('input', () => {
  // quita los espacios del inicio y cambia 2 o mas espacios seguidos por uno solo
  const limpio = $(id).value.replace(/^ +/, '').replace(/ {2,}/g, ' ');
  // solo reescribimos el valor si cambio, para que el cursor no salte sin necesidad
  if (limpio !== $(id).value) $(id).value = limpio;
}));