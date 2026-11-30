/* Lógica de consultas, filtros y exportación de reportes */
// php que devuelve los datos del reporte (movimientos y existencias)
const API_REP = '../php/reportes.php';
// php de movimientos; de aqui sacamos la lista de productos para el filtro
const API_MOV = '../php/movimientos.php';
// atajo para document.getElementById
const $ = (id) => document.getElementById(id);
// igual que limpiar en los otros archivos: cambia caracteres especiales por codigos HTML para evitar XSS
const esc = (valor) => String(valor == null ? '' : valor).replace(/[&<>"']/g, (caracter) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[caracter]));
// da formato de dinero a un numero: siempre dos decimales (por ejemplo 12.5 queda 12.50)
// si no hay total (los ajustes llegan como null) devuelve un guion largo
const dinero = (valor) => valor == null ? '—' : Number(valor).toFixed(2);

// nombres bonitos de cada tipo de movimiento
const ETIQUETA = {
  'ENTRADA': 'Entrada',
  'SALIDA': 'Salida',
  'AJUSTE+': 'Ajuste (+)',
  'AJUSTE-': 'Ajuste (-)'
};
// aqui se guardan los movimientos que se estan mostrando, para poder exportarlos a CSV
let datosReporte = [];

// muestra un mensaje de error en rojo
function mostrarError(texto) {
  $('mensaje').textContent = texto;
  $('mensaje').className = 'mensaje mal';
}

// borra el mensaje de la pantalla
function limpiarMensaje() {
  $('mensaje').textContent = '';
  $('mensaje').className = 'mensaje';
}

// devuelve la fecha de hoy como AAAA-MM-DD usando la hora de la computadora (no la de UTC)
function fechaLocal() {
  const ahora = new Date();
  return [ahora.getFullYear(), String(ahora.getMonth() + 1).padStart(2, '0'), String(ahora.getDate()).padStart(2, '0')].join('-');
}
// fecha de hoy guardada para usarla en varias partes
const HOY = fechaLocal();
// los campos de fecha no dejan escoger dias futuros
// la fecha desde no puede pasar de la fecha hasta ni de hoy, y la fecha hasta no puede ser menor que desde
$('fecha_inicio').max = HOY;
$('fecha_hasta').max = HOY;

// El esquema usa productos.id_producto, no productos.codigo.
// llena el select de productos con las opciones del filtro
function cargarProductos() {
  // pedimos el catalogo al php de movimientos
  return fetch(API_MOV + '?catalogos=1')
    .then((respuesta) => {
      // si el servidor respondio con error lanzamos una excepcion para que la atrape el catch
      if (!respuesta.ok) throw new Error('No se pudo consultar el catálogo.');
      return respuesta.json();
    })
    .then((catalogos) => {
      // nos aseguramos de que productos sea una lista; si no, usamos una vacia
      const productos = Array.isArray(catalogos.productos) ? catalogos.productos : [];
      // primera opcion Todos los productos y luego una opcion por cada producto con su id y descripcion
      $('codigo').innerHTML = '<option value="">Todos los productos</option>' + productos.map((producto) => {
        // ?? usa codigo si id_producto no existe (por si cambia el nombre del campo)
        const id = producto.id_producto ?? producto.codigo;
        const descripcion = producto.descripcion || producto.producto || 'Producto';
        // si un producto no tiene id lo saltamos
        if (id == null) return '';
        return '<option value="' + esc(id) + '">' + esc(id) + ' - ' + esc(descripcion) + '</option>';
      }).join('');
    })
    // si falla mostramos un error y lo dejamos en consola
    .catch((error) => {
      console.error('Error al cargar productos:', error);
      mostrarError('No se pudo cargar la lista de productos.');
    });
}

// dibuja la tabla del reporte con los movimientos recibidos
function pintar(datos) {
  // guardamos los datos (o una lista vacia si no llego una lista)
  datosReporte = Array.isArray(datos) ? datos : [];
  // cuerpo de la tabla donde van las filas
  const cuerpo = $('tablaReporte_datos');
  // si hay movimientos armamos una fila por cada uno, si no mostramos un mensaje
  cuerpo.innerHTML = datosReporte.length
    // cada fila lleva fecha, tipo, id y producto, cantidad, total y comentario (todo pasado por esc)
    ? datosReporte.map((movimiento) => '<tr>' +
        '<td>' + esc(movimiento.fecha) + '</td>' +
        '<td>' + esc(ETIQUETA[movimiento.tipo] || movimiento.tipo) + '</td>' +
        '<td>' + esc((movimiento.id_producto ?? movimiento.codigo ?? '') + ' - ' + (movimiento.producto || '')) + '</td>' +
        '<td>' + esc(movimiento.cantidad) + '</td>' +
        // total del movimiento (entrada: cantidad por costo, salida: cantidad por precio, ya calculado en el php); en los ajustes sale un guion
        '<td>' + esc(dinero(movimiento.total)) + '</td>' +
        '<td>' + esc(movimiento.comentario) + '</td>' +
      '</tr>').join('')
    // mensaje cuando los filtros no devuelven nada (colspan 6 = ocupa las 6 columnas)
    : '<tr><td colspan="6" class="vacio">No hay movimientos con esos filtros.</td></tr>';
}

// dibuja la tabla de existencia actual de los productos
function pintarExistencias(datos) {
  // nos aseguramos de que sea una lista
  const lista = Array.isArray(datos) ? datos : [];
  // una fila por producto con su existencia, o un mensaje si no hay productos
  $('tablaExistencia_datos').innerHTML = lista.length
    ? lista.map((producto) => '<tr>' +
        '<td>' + esc(producto.id_producto) + '</td>' +
        '<td>' + esc(producto.descripcion) + '</td>' +
        '<td class="cantidad"><span>' + esc(producto.existencia) + '</span></td>' +
      '</tr>').join('')
    : '<tr><td colspan="3" class="vacio">No hay productos registrados.</td></tr>';
}

// pide al servidor la existencia actual (de todos o del producto filtrado)
function consultarExistencias() {
  // URLSearchParams arma los parametros de la URL; existencias=1 le dice al php que queremos la existencia y no los movimientos
  const parametros = new URLSearchParams({ existencias: '1' });
  // si hay un producto elegido lo agregamos como filtro
  if ($('codigo').value) parametros.set('codigo', $('codigo').value);
  // hacemos la peticion al php de reportes
  return fetch(API_REP + '?' + parametros.toString())
    .then((respuesta) => respuesta.json().then((contenido) => {
      // si hubo error mostramos el mensaje que mando el servidor o uno por defecto
      if (!respuesta.ok) throw new Error(contenido.error || 'No se pudo cargar la existencia.');
      return contenido;
    }))
    // si todo salio bien dibujamos la tabla
    .then(pintarExistencias)
    .catch((error) => {
      console.error('Error al consultar la existencia:', error);
      $('tablaExistencia_datos').innerHTML = '<tr><td colspan="3" class="vacio">Ocurrió un error al consultar la existencia.</td></tr>';
    });
}

// funcion principal: lee los filtros, pide el reporte al servidor y lo muestra
function consultar() {
  // quitamos cualquier mensaje anterior
  limpiarMensaje();
  // tambien actualizamos la tabla de existencia
  consultarExistencias();
  // aqui se arman los filtros que se mandan al php
  const parametros = new URLSearchParams();
  if ($('codigo').value) parametros.set('codigo', $('codigo').value);
  // cada filtro se agrega solo si el usuario lo lleno
  if ($('fecha_inicio').value) parametros.set('desde', $('fecha_inicio').value);
  if ($('fecha_hasta').value) parametros.set('hasta', $('fecha_hasta').value);

  // pasamos los parametros a texto, por ejemplo codigo=3&desde=2026-11-01
  const consulta = parametros.toString();
  // mensaje mientras llega la respuesta
  $('mensaje').textContent = 'Cargando reporte…';
  $('mensaje').className = 'mensaje';

  // pedimos el reporte; el ? solo se agrega si hay filtros
  return fetch(API_REP + (consulta ? '?' + consulta : ''))
    .then((respuesta) => respuesta.json().then((contenido) => {
      // si el servidor respondio con error lo mostramos
      if (!respuesta.ok) throw new Error(contenido.error || 'No se pudo cargar el reporte.');
      return contenido;
    }))
    // si todo salio bien dibujamos la tabla y quitamos el mensaje de carga
    .then((datos) => {
      pintar(datos);
      limpiarMensaje();
    })
    .catch((error) => {
      console.error('Error al consultar el reporte:', error);
      // si fallo dejamos la lista vacia para que no se exporten datos viejos
      datosReporte = [];
      $('tablaReporte_datos').innerHTML = '<tr><td colspan="6" class="vacio">Ocurrió un error al consultar el reporte.</td></tr>';
      mostrarError(error.message || 'No se pudo cargar el reporte.');
    });
}

// revisa que las fechas tengan sentido antes de consultar
function validarFechas() {
  const desde = $('fecha_inicio').value;
  const hasta = $('fecha_hasta').value;
  $('fecha_inicio').max = hasta && hasta < HOY ? hasta : HOY;
  $('fecha_hasta').min = desde || '';

  // no se aceptan fechas futuras
  if ((desde && desde > HOY) || (hasta && hasta > HOY)) {
    mostrarError('Las fechas no pueden ser posteriores a hoy.');
    return;
  }
  // la fecha desde no puede ser mayor que la hasta
  if (desde && hasta && desde > hasta) {
    mostrarError('La fecha "desde" no puede ser posterior a "hasta".');
    return;
  }
  // si todo esta bien se consulta el reporte
  consultar();
}

// genera un archivo .csv con lo que se ve en la tabla y lo descarga
function exportarCSV() {
  // si no hay datos mostramos un aviso y no exportamos
  if (!datosReporte.length) {
    mostrarError('No hay datos para exportar.');
    return;
  }
  // arreglo de filas: la primera son los encabezados y luego una fila por movimiento
  const filas = [
    ['Fecha', 'Movimiento', 'ID / Producto', 'Cantidad', 'Total', 'Comentario'],
    ...datosReporte.map((movimiento) => [
      movimiento.fecha,
      ETIQUETA[movimiento.tipo] || movimiento.tipo,
      (movimiento.id_producto ?? movimiento.codigo ?? '') + ' - ' + (movimiento.producto || ''),
      movimiento.cantidad,
      // el total tambien se exporta con 2 decimales (o con un guion en los ajustes)
      dinero(movimiento.total),
      movimiento.comentario
    ])
  ];
  // armamos el texto del CSV: \uFEFF al inicio hace que Excel lea bien las tildes; cada valor va entre comillas (las comillas internas se duplican) y las columnas se separan con punto y coma
  const csv = '\uFEFF' + filas.map((fila) => fila.map((valor) =>
    '"' + String(valor == null ? '' : valor).replace(/"/g, '""') + '"'
  ).join(';')).join('\r\n');
  // creamos un archivo temporal en memoria (Blob) con el texto y obtenemos un enlace para descargarlo
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  // creamos un enlace <a> invisible para disparar la descarga
  const enlace = document.createElement('a');
  enlace.href = url;
  // nombre del archivo descargado, con la fecha de hoy
  enlace.download = 'reporte-inventario-' + HOY + '.csv';
  // se agrega a la pagina, se le da click por codigo y se quita
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  // liberamos la memoria del archivo temporal
  URL.revokeObjectURL(url);
}

// eventos: al cambiar el producto se consulta de nuevo; al cambiar las fechas se validan y luego se consulta
$('codigo').addEventListener('change', consultar);
$('fecha_inicio').addEventListener('change', validarFechas);
$('fecha_hasta').addEventListener('change', validarFechas);
// boton Exportar a CSV
$('export').addEventListener('click', exportarCSV);
// boton Limpiar: vuelve los filtros a su estado inicial y consulta todo otra vez
$('limpiar').addEventListener('click', () => {
  $('codigo').value = '';
  $('fecha_inicio').value = '';
  $('fecha_hasta').value = '';
  $('fecha_inicio').max = HOY;
  $('fecha_hasta').min = '';
  consultar();
});

// Primero carga las opciones del filtro y luego muestra el reporte completo.
// al abrir la pagina se cargan las opciones del filtro y luego se consulta el reporte sin filtros
cargarProductos().then(consultar);