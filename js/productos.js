/* ==========================================================
   productos.js  -  Logica de la pantalla de Productos
   PATRON del CRUD: cargar lista -> pintar tabla -> formulario
   (crear / modificar) -> eliminar. Copien este archivo para
   clientes y proveedores cambiando CAMPOS y la URL del PHP.
   id_producto es AUTO_INCREMENT: no hay campo en el formulario,
   el ID solo se guarda en idEditando cuando se modifica un producto.
   ========================================================== */
// ruta del php de productos (../ porque este js se usa desde la carpeta paginas)
const API = '../php/productos.php';
// ids de los inputs de texto/numero del formulario. El ITBMS no esta aqui porque es un select y se lee aparte
const CAMPOS = ['descripcion', 'marca', 'unidad', 'costo', 'precio', 'comentario'];
// atajo para document.getElementById
const $ = (id) => document.getElementById(id);
// cambia los caracteres especiales por codigos HTML para que el texto de la base de datos no se ejecute como codigo (evita XSS)
const limpiar = (t) => String(t ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let productos = [];      // copia local de la lista (para editar sin volver a pedirla)
let editando = false;    // false = creando | true = modificando
let idEditando = null;   // id_producto del producto que se esta modificando

// Muestra un mensaje de exito o error
function avisar(texto, ok) {
  // escribimos el texto en el parrafo de mensajes
  $('mensaje').textContent = texto;
  // clase mal (rojo) si ok es false, clase bien (verde) en los demas casos
  $('mensaje').className = 'mensaje ' + (ok === false ? 'mal' : 'bien');
}

// Habla con el PHP: sin datos = leer (GET) | con datos = crear / modificar / eliminar (POST)
async function pedir(datos) {
  // sin datos hace un GET; con datos hace un POST mandando los datos en JSON
  const r = await fetch(API, datos && {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(datos)
  });
  // pasamos la respuesta de JSON a objeto de JavaScript
  return r.json();
}

// LEER: pide la lista al servidor y la dibuja en la tabla
async function cargar() {
  // pedimos todos los productos al PHP y los guardamos en la variable
  productos = await pedir();
  // si hay productos dibujamos una fila por cada uno, si no mostramos el mensaje de tabla vacia
  $('tabla').innerHTML = productos.length
    // por cada producto armamos un <tr>. toFixed(2) deja el costo y el precio con 2 decimales, y itbms == 1 se muestra como Si o No
    ? productos.map((p) => `<tr>
        // celdas con los datos del producto (limpiar evita que se ejecute codigo)
        <td>${limpiar(p.id_producto)}</td><td>${limpiar(p.descripcion)}</td>
        <td>${limpiar(p.marca)}</td><td>${limpiar(p.unidad)}</td>
        <td>${Number(p.costo).toFixed(2)}</td><td>${Number(p.precio).toFixed(2)}</td>
        <td>${p.itbms == 1 ? 'Sí' : 'No'}</td><td>${limpiar(p.comentario)}</td>
        // celda con los botones Editar y Eliminar; cada boton guarda su accion y el id del producto
        <td class="acciones">
          <button data-accion="editar" data-id="${limpiar(p.id_producto)}" class="editar">Editar</button>
          <button data-accion="eliminar" data-id="${limpiar(p.id_producto)}" class="peligro">Eliminar</button>
        </td></tr>`).join('')
    // mensaje cuando no hay productos
    : '<tr><td colspan="7" class="vacio">Aún no hay productos. Complete el formulario para crear el primero.</td></tr>';
}

// Deja el formulario limpio y en modo "crear"
function limpiarFormulario() {
  // vacia el formulario
  $('formulario').reset();
  // volvemos al modo crear
  editando = false;
  // ya no hay ningun producto en edicion
  idEditando = null;
  // el titulo vuelve a Nuevo producto
  $('titulo-form').textContent = 'Nuevo producto';
}

// GUARDAR (crear o modificar) con validaciones del lado del navegador
$('formulario').addEventListener('submit', async (e) => {
  // evita que el formulario recargue la pagina
  e.preventDefault();
  // armamos lo que se manda: la accion depende de si estamos editando, y itbms es true cuando el select vale 1
  const datos = { accion: editando ? 'modificar' : 'crear', itbms: $('itbms').value === '1' };
  // leemos cada input por su id y guardamos su valor sin espacios sobrantes
  CAMPOS.forEach((c) => (datos[c] = $(c).value.trim()));
  // solo al modificar se envia el id
  if (editando) datos.id_producto = idEditando;   // al crear no se envia: lo genera la base
  // si el costo esta vacio se guarda 0 (||= asigna solo cuando el valor es vacio)
  datos.costo ||= 0;
  datos.precio ||= 0;

  // validacion: descripcion y unidad son obligatorias
  if (!datos.descripcion || !datos.unidad) return avisar('Complete la descripción y la unidad.', false);
  // validacion: ni costo ni precio pueden ser negativos
  if (datos.costo < 0 || datos.precio < 0) return avisar('Costo y precio no pueden ser negativos.', false);

  // intentamos guardar
  try {
    // mandamos los datos y esperamos la respuesta del servidor
    const r = await pedir(datos);
    // mostramos el mensaje del servidor
    avisar(r.mensaje, r.ok);
    // si se guardo bien limpiamos el formulario y recargamos la tabla
    if (r.ok) { limpiarFormulario(); cargar(); }
  // si falla la peticion avisamos
  } catch {
    avisar('No se pudo contactar al servidor.', false);
  }
});

// Botones Editar / Eliminar de cada fila (un solo escuchador para toda la tabla)
$('tabla').addEventListener('click', async (e) => {
  // buscamos el boton que presionaron (Editar o Eliminar de cualquier fila)
  const boton = e.target.closest('button');
  // si no fue un boton no hacemos nada
  if (!boton) return;
  // leemos la accion y el id guardados en el boton (data-accion y data-id)
  const { accion, id } = boton.dataset;

  // EDITAR: llevamos los datos de la fila al formulario
  if (accion === 'editar') {
    // buscamos el producto en la lista que ya tenemos (el id viene como texto, por eso se compara con String)
    const p = productos.find((x) => String(x.id_producto) === id);
    // llenamos cada input con el valor del producto (vacio si es null)
    CAMPOS.forEach((c) => ($(c).value = p[c] ?? ''));
    // el select de ITBMS se pone en 1 (Si) o 0 (No)
    $('itbms').value = p.itbms == 1 ? '1' : '0';
    // ahora estamos en modo modificar
    editando = true;
    // guardamos el id para enviarlo al guardar; el usuario no puede cambiarlo
    idEditando = Number(id);                     // el ID no se edita: solo se recuerda
    // el titulo avisa que estamos modificando
    $('titulo-form').textContent = 'Modificar producto ' + id;
    // ponemos el cursor en el primer campo
    $('descripcion').focus();
  }

  // ELIMINAR: confirm pide confirmacion antes de borrar
  if (accion === 'eliminar' && confirm('¿Eliminar el producto ' + id + '?')) {
    // intentamos eliminar
    try {
      // mandamos la accion eliminar con el id del producto
      const r = await pedir({ accion, id_producto: Number(id) });
      avisar(r.mensaje, r.ok);
      // recargamos la tabla para que ya no aparezca
      if (r.ok) cargar();
    // si falla la peticion avisamos
    } catch {
      avisar('No se pudo contactar al servidor.', false);
    }
  }
});

// boton Cancelar: limpia el formulario
$('cancelar').addEventListener('click', limpiarFormulario);
// al abrir la pagina cargamos los productos; si falla mostramos el error
cargar().catch(() => avisar('No se pudo cargar la lista. Revise la conexión.', false));

// validacion de descripcion, marca
['descripcion', 'marca'].forEach((id) => $(id).addEventListener('input', () => {
  // se borra lo que no sea letra, numero o simbolo permitido en descripcion y marca
  $(id).value = $(id).value.replace(/[^\p{L}\d .,&#'()\/-]/gu, '');
}));

// validacion de unidad 
$('unidad').addEventListener('input', () => {
  // la unidad solo acepta letras, espacios y punto
  $('unidad').value = $('unidad').value.replace(/[^\p{L} .]/gu, '');
});

// validacion de comentario
$('comentario').addEventListener('input', () => {
  // el comentario acepta letras, numeros, espacios y signos de puntuacion normales
  $('comentario').value = $('comentario').value.replace(/[^\p{L}\d\s.,;:!?¿¡()'"%&#\/@+-]/gu, '');
});

// validacion de costo y precio
['costo', 'precio'].forEach((id) => $(id).addEventListener('keydown', (e) => {
  // keydown se ejecuta al presionar una tecla; si es e, E, + o - la bloqueamos con preventDefault porque el input number las deja pasar
  if (['e', 'E', '+', '-'].includes(e.key)) e.preventDefault();   // sin notación científica ni negativos
}));

// en estos campos no se permite empezar con espacio ni dejar dos espacios seguidos
['descripcion', 'marca', 'unidad', 'comentario'].forEach((id) => $(id).addEventListener('input', () => {
  // quita espacios del inicio y cambia 2 o mas espacios seguidos por uno solo
  const limpio = $(id).value.replace(/^ +/, '').replace(/ {2,}/g, ' ');
  // solo se reescribe si cambio, para no mover el cursor
  if (limpio !== $(id).value) $(id).value = limpio;
}));