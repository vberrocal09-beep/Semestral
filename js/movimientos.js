/* ==========================================================
   movimientos.js  -  Logica compartida de Entradas, Despachos y Ajustes
   El tipo de pantalla viene del HTML:  <body data-tipo="ENTRADA|SALIDA|AJUSTE">
   Se usan promesas (.then) para evitar falsos errores en Eclipse.
   ========================================================== */
// ruta del php que maneja todos los movimientos
const API  = '../php/movimientos.php';
// tipo de pantalla (ENTRADA, SALIDA o AJUSTE). Se lee del atributo data-tipo del body de cada html, asi un solo js sirve para las 3 paginas
const TIPO = document.body.dataset.tipo;           // que pantalla es
// atajo para document.getElementById
const $ = (id) => document.getElementById(id);
// cambia caracteres especiales por codigos HTML (evita XSS)
const limpiar = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// nombres bonitos de cada tipo de movimiento
const ETIQUETA = { 'ENTRADA': 'Entrada', 'SALIDA': 'Salida', 'AJUSTE+': 'Ajuste (+)', 'AJUSTE-': 'Ajuste (-)' };

// listas para los select: productos (con su existencia), proveedores y clientes
let catalogos = { productos: [], proveedores: [], clientes: [] };
let lista = [];            // movimientos mostrados en la tabla
let editandoId = null;     // null = creando | numero = modificando ese movimiento

// ---------- Utilidades ----------
// muestra un mensaje; en rojo si ok es false y en verde si no
function avisar(texto, ok) {
  $('mensaje').textContent = texto;
  $('mensaje').className = 'mensaje ' + (ok === false ? 'mal' : 'bien');
}
// devuelve la fecha de hoy como AAAA-MM-DD. padStart agrega un 0 adelante cuando el mes o el dia tiene un solo digito
function hoy() {                                   // fecha de hoy en formato AAAA-MM-DD
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
// manda un POST con los datos en JSON y devuelve la respuesta ya convertida a objeto
function enviar(datos) {
  return fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos) })
    .then(function (r) { return r.json(); });
}
// Llena una lista desplegable y conserva lo que estaba seleccionado
// llena un select con opciones. Recibe el select, la lista, que campo es el valor, una funcion que arma el texto y el texto de la primera opcion vacia
function llenar(select, items, campoValor, campoTexto, vacio) {
  // guardamos lo que estaba seleccionado para no perderlo al recargar las opciones
  const antes = select.value;
  select.innerHTML = '<option value="">' + vacio + '</option>' + items.map(function (i) {
    return '<option value="' + limpiar(i[campoValor]) + '">' + limpiar(campoTexto(i)) + '</option>';
  }).join('');
  // volvemos a seleccionar lo que estaba elegido antes
  select.value = antes;
}
// Muestra la existencia actual del producto elegido
// muestra debajo del select cuantas unidades hay del producto elegido
function mostrarExistencia() {
  // buscamos el producto elegido en la lista
  const p = catalogos.productos.find(function (x) { return String(x.id_producto) === $('codigo').value; });
  $('existencia').textContent = p ? 'Existencia actual: ' + p.existencia + ' unidades' : 'Elija un producto para ver su existencia.';
}

// da formato al total con 2 decimales; si no tiene total (los ajustes) muestra una raya
function totalMovimiento(m) {
  return m.total == null ? '—' : Number(m.total).toFixed(2);
}

// ---------- Cargar datos ----------
// pide al servidor los productos, proveedores y clientes y llena los select
function cargarCatalogos() {
  return fetch(API + '?catalogos=1').then(function (r) { return r.json(); }).then(function (c) {
    // guardamos las listas para usarlas despues (por ejemplo para ver la existencia)
    catalogos = c;
    // llenamos los 3 select: producto, proveedor y cliente
    llenar($('codigo'), c.productos, 'id_producto', function (p) { return p.id_producto + ' - ' + p.descripcion; }, 'Seleccione un producto');
    llenar($('id_proveedor'), c.proveedores, 'id_proveedor', function (p) { return p.nombre; }, 'Seleccione un proveedor');
    llenar($('id_cliente'), c.clientes, 'id_cliente', function (p) { return p.nombre; }, 'Seleccione un cliente');
    // actualizamos el texto de existencia
    mostrarExistencia();
  });
}
// pide los movimientos de esta pantalla (segun TIPO) y llena la tabla
function cargarLista() {
  return fetch(API + '?tipo=' + TIPO).then(function (r) { return r.json(); }).then(function (datos) {
    // guardamos la lista para poder editar sin volver a pedirla
    lista = datos;
    // si hay movimientos dibujamos una fila por cada uno, si no mostramos el mensaje de vacio
    $('tabla').innerHTML = lista.length
      // por cada movimiento armamos una fila. Los ajustes no muestran las columnas de total ni de proveedor o cliente
      ? lista.map(function (m) {
          return '<tr><td>' + limpiar(m.fecha) + '</td><td>' + ETIQUETA[m.tipo] + '</td><td>' + limpiar(m.producto) + '</td>' +
            '<td>' + limpiar(m.cantidad) + '</td>' + (TIPO === 'AJUSTE' ? '' : '<td>' + totalMovimiento(m) + '</td><td>' + limpiar(m.tercero) + '</td>') + '<td>' + limpiar(m.comentario) + '</td>' +
            '<td class="acciones"><button data-accion="editar" data-id="' + m.id_movimiento + '" class="editar">Editar</button> ' +
            '<button data-accion="eliminar" data-id="' + m.id_movimiento + '" class="peligro">Eliminar</button></td></tr>';
        }).join('')
      // mensaje cuando no hay registros; el colspan cambia segun la cantidad de columnas de cada pantalla
      : '<tr><td colspan="' + (TIPO === 'AJUSTE' ? 6 : 8) + '" class="vacio">Aún no hay registros. Complete el formulario para crear el primero.</td></tr>';
  });
}
// vuelve a pedir catalogos y tabla, asi la existencia mostrada siempre esta actualizada
function recargar() { cargarCatalogos(); cargarLista(); }   // actualiza existencias y tabla

// ---------- Formulario ----------
// deja el formulario limpio y en modo crear
function limpiarFormulario() {
  // vacia los campos
  $('formulario').reset();
  // la fecha empieza en el dia de hoy
  $('fecha').value = hoy();
  // no se pueden poner fechas futuras
  $('fecha').max = hoy();
  // null = estamos creando, no modificando
  editandoId = null;
  $('titulo-form').textContent = 'Nuevo registro';
  mostrarExistencia();
}
// Segun la pantalla se muestran solo los campos que corresponden
// segun la pantalla se muestran solo los campos que corresponden: proveedor en entradas, cliente en despachos y tipo de ajuste en ajustes
$('grupo-proveedor').hidden = TIPO !== 'ENTRADA';
$('grupo-cliente').hidden   = TIPO !== 'SALIDA';
$('grupo-signo').hidden     = TIPO !== 'AJUSTE';
// cuando cambian el producto se actualiza la existencia que se muestra
$('codigo').addEventListener('change', mostrarExistencia);

// Guardar (crear o modificar) con validaciones del navegador
// al guardar: se validan los datos y se mandan al servidor
$('formulario').addEventListener('submit', function (e) {
  // evita que la pagina se recargue
  e.preventDefault();
  // en ajustes el tipo es AJUSTE mas el signo elegido (AJUSTE+ o AJUSTE-); en las demas pantallas es el mismo TIPO
  const tipo = TIPO === 'AJUSTE' ? 'AJUSTE' + $('signo').value : TIPO;     // AJUSTE+ o AJUSTE-
  // pasamos la cantidad de texto a numero para validarla
  const cantidad = Number($('cantidad').value);
  // objeto con todo lo que se manda al PHP. Si hay editandoId la accion es modificar, si no crear
  const datos = {
    accion: editandoId ? 'modificar' : 'crear', id_movimiento: editandoId, tipo: tipo,
    id_producto: $('codigo').value, cantidad: $('cantidad').value, fecha: $('fecha').value,
    id_proveedor: $('id_proveedor').value, id_cliente: $('id_cliente').value, comentario: $('comentario').value.trim()
  };
  // validaciones del navegador: producto elegido
  if (!datos.id_producto) { avisar('Seleccione un producto.', false); return; }
  // la cantidad debe ser un entero de 1 en adelante
  if (!Number.isInteger(cantidad) || cantidad < 1) { avisar('La cantidad debe ser un entero mayor que cero.', false); return; }
  // la fecha es obligatoria
  if (!datos.fecha) { avisar('Indique la fecha.', false); return; }
  // una entrada necesita proveedor
  if (tipo === 'ENTRADA' && !datos.id_proveedor) { avisar('Seleccione un proveedor.', false); return; }
  // una salida necesita cliente
  if (tipo === 'SALIDA' && !datos.id_cliente) { avisar('Seleccione un cliente.', false); return; }
  // un ajuste necesita comentario explicando el motivo
  if (TIPO === 'AJUSTE' && !datos.comentario) { avisar('Explique el motivo del ajuste en el comentario.', false); return; }
  
  // Aviso rapido de existencia (al crear). El servidor siempre hace la validacion final.
  // buscamos el producto para saber su existencia actual
  const p = catalogos.productos.find(function (x) { return String(x.id_producto) === String(datos.id_producto); });
  // si es una salida o un ajuste negativo y la cantidad supera la existencia, avisamos de una vez sin ir al servidor
  if (!editandoId && (tipo === 'SALIDA' || tipo === 'AJUSTE-') && p && cantidad > Number(p.existencia)) {
    avisar('Existencia insuficiente: solo hay ' + p.existencia + ' unidades.', false); return;
  }
  // mandamos el movimiento al servidor y mostramos su respuesta
  enviar(datos).then(function (r) {
    avisar(r.mensaje, r.ok);
    // si se guardo bien limpiamos el formulario y actualizamos tabla y existencias
    if (r.ok) { limpiarFormulario(); recargar(); }
  // si falla la conexion avisamos
  }).catch(function () { avisar('No se pudo contactar al servidor.', false); });
});

// Botones Editar / Eliminar de la tabla
// un solo escuchador para todos los botones Editar y Eliminar de la tabla
$('tabla').addEventListener('click', function (e) {
  // buscamos el boton presionado
  const b = e.target.closest('button');
  // si no fue un boton no se hace nada
  if (!b) return;
  // id del movimiento, guardado en el boton
  const id = Number(b.dataset.id);
  // buscamos ese movimiento en la lista local
  const m = lista.find(function (x) { return Number(x.id_movimiento) === id; });

  // EDITAR: pasamos los datos del movimiento al formulario
  if (b.dataset.accion === 'editar') {
    // guardamos el id para que al guardar se haga modificar
    editandoId = id;
    // llenamos cada campo con los datos del movimiento
    $('codigo').value = m.id_producto; $('cantidad').value = m.cantidad; $('fecha').value = m.fecha;
    // el || '' deja el select vacio si no hay proveedor o cliente
    $('id_proveedor').value = m.id_proveedor || ''; $('id_cliente').value = m.id_cliente || '';
    $('comentario').value = m.comentario || '';
    // en ajustes el ultimo caracter del tipo (+ o -) dice el signo
    if (TIPO === 'AJUSTE') $('signo').value = m.tipo.slice(-1);
    // el titulo avisa que estamos modificando
    $('titulo-form').textContent = 'Modificar registro #' + id;
    mostrarExistencia();
  }
  // ELIMINAR: se pide confirmacion y se manda la orden al servidor
  if (b.dataset.accion === 'eliminar' && confirm('¿Eliminar este movimiento?')) {
    enviar({ accion: 'eliminar', id_movimiento: id }).then(function (r) {
      avisar(r.mensaje, r.ok);
      if (r.ok) recargar();
    });
  }
});
// boton Cancelar: limpia el formulario
$('cancelar').addEventListener('click', limpiarFormulario);

// al abrir la pagina dejamos el formulario listo
limpiarFormulario();
// primero se cargan las listas de los select y luego la tabla; si falla avisamos
cargarCatalogos().then(cargarLista).catch(function () { avisar('No se pudo cargar la información. Revise la conexión.', false); });

// en el comentario no se permite empezar con espacio ni dejar dos espacios seguidos
['comentario'].forEach((id) => $(id).addEventListener('input', () => {
  // quita espacios del inicio y cambia 2 o mas espacios seguidos por uno solo
  const limpio = $(id).value.replace(/^ +/, '').replace(/ {2,}/g, ' ');
  // solo se reescribe si cambio
  if (limpio !== $(id).value) $(id).value = limpio;
}));