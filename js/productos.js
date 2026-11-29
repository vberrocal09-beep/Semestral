/* ==========================================================
   productos.js  -  Logica de la pantalla de Productos
   PATRON del CRUD: cargar lista -> pintar tabla -> formulario
   (crear / modificar) -> eliminar. Copien este archivo para
   clientes y proveedores cambiando CAMPOS y la URL del PHP.
   id_producto es AUTO_INCREMENT: no hay campo en el formulario,
   el ID solo se guarda en idEditando cuando se modifica un producto.
   ========================================================== */
const API = '../php/productos.php';
const CAMPOS = ['descripcion', 'marca', 'unidad', 'costo', 'precio', 'comentario'];
const $ = (id) => document.getElementById(id);
const limpiar = (t) => String(t ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let productos = [];      // copia local de la lista (para editar sin volver a pedirla)
let editando = false;    // false = creando | true = modificando
let idEditando = null;   // id_producto del producto que se esta modificando

// Muestra un mensaje de exito o error
function avisar(texto, ok) {
  $('mensaje').textContent = texto;
  $('mensaje').className = 'mensaje ' + (ok === false ? 'mal' : 'bien');
}

// Habla con el PHP: sin datos = leer (GET) | con datos = crear / modificar / eliminar (POST)
async function pedir(datos) {
  const r = await fetch(API, datos && {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(datos)
  });
  return r.json();
}

// LEER: pide la lista al servidor y la dibuja en la tabla
async function cargar() {
  productos = await pedir();
  $('tabla').innerHTML = productos.length
    ? productos.map((p) => `<tr>
        <td>${limpiar(p.id_producto)}</td><td>${limpiar(p.descripcion)}</td>
        <td>${limpiar(p.marca)}</td><td>${limpiar(p.unidad)}</td>
        <td>${Number(p.costo).toFixed(2)}</td><td>${Number(p.precio).toFixed(2)}</td>
        <td>${p.itbms == 1 ? 'Sí' : 'No'}</td><td>${limpiar(p.comentario)}</td>
        <td class="acciones">
          <button data-accion="editar" data-id="${limpiar(p.id_producto)}" class="editar">Editar</button>
          <button data-accion="eliminar" data-id="${limpiar(p.id_producto)}" class="peligro">Eliminar</button>
        </td></tr>`).join('')
    : '<tr><td colspan="7" class="vacio">Aún no hay productos. Complete el formulario para crear el primero.</td></tr>';
}

// Deja el formulario limpio y en modo "crear"
function limpiarFormulario() {
  $('formulario').reset();
  editando = false;
  idEditando = null;
  $('titulo-form').textContent = 'Nuevo producto';
}

// GUARDAR (crear o modificar) con validaciones del lado del navegador
$('formulario').addEventListener('submit', async (e) => {
  e.preventDefault();
  const datos = { accion: editando ? 'modificar' : 'crear', itbms: $('itbms').value === '1' };
  CAMPOS.forEach((c) => (datos[c] = $(c).value.trim()));
  if (editando) datos.id_producto = idEditando;   // al crear no se envia: lo genera la base
  datos.costo ||= 0;
  datos.precio ||= 0;

  if (!datos.descripcion || !datos.unidad) return avisar('Complete la descripción y la unidad.', false);
  if (datos.costo < 0 || datos.precio < 0) return avisar('Costo y precio no pueden ser negativos.', false);

  try {
    const r = await pedir(datos);
    avisar(r.mensaje, r.ok);
    if (r.ok) { limpiarFormulario(); cargar(); }
  } catch {
    avisar('No se pudo contactar al servidor.', false);
  }
});

// Botones Editar / Eliminar de cada fila (un solo escuchador para toda la tabla)
$('tabla').addEventListener('click', async (e) => {
  const boton = e.target.closest('button');
  if (!boton) return;
  const { accion, id } = boton.dataset;

  if (accion === 'editar') {
    const p = productos.find((x) => String(x.id_producto) === id);
    CAMPOS.forEach((c) => ($(c).value = p[c] ?? ''));
    $('itbms').value = p.itbms == 1 ? '1' : '0';
    editando = true;
    idEditando = Number(id);                     // el ID no se edita: solo se recuerda
    $('titulo-form').textContent = 'Modificar producto ' + id;
    $('descripcion').focus();
  }

  if (accion === 'eliminar' && confirm('¿Eliminar el producto ' + id + '?')) {
    try {
      const r = await pedir({ accion, id_producto: Number(id) });
      avisar(r.mensaje, r.ok);
      if (r.ok) cargar();
    } catch {
      avisar('No se pudo contactar al servidor.', false);
    }
  }
});

$('cancelar').addEventListener('click', limpiarFormulario);
cargar().catch(() => avisar('No se pudo cargar la lista. Revise la conexión.', false));

// validacion de descripcion, marca
['descripcion', 'marca'].forEach((id) => $(id).addEventListener('input', () => {
  $(id).value = $(id).value.replace(/[^\p{L}\d .,&#'()\/-]/gu, '');
}));

// validacion de unidad 
$('unidad').addEventListener('input', () => {
  $('unidad').value = $('unidad').value.replace(/[^\p{L} .]/gu, '');
});

// validacion de comentario
$('comentario').addEventListener('input', () => {
  $('comentario').value = $('comentario').value.replace(/[^\p{L}\d\s.,;:!?¿¡()'"%&#\/@+-]/gu, '');
});

// validacion de costo y precio
['costo', 'precio'].forEach((id) => $(id).addEventListener('keydown', (e) => {
  if (['e', 'E', '+', '-'].includes(e.key)) e.preventDefault();   // sin notación científica ni negativos
}));

['descripcion', 'marca', 'unidad', 'comentario'].forEach((id) => $(id).addEventListener('input', () => {
  const limpio = $(id).value.replace(/^ +/, '').replace(/ {2,}/g, ' ');
  if (limpio !== $(id).value) $(id).value = limpio;
}));