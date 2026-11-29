/* Lógica de consultas, filtros y exportación de reportes */
const API_REP = '../php/reportes.php';
const API_MOV = '../php/movimientos.php';
const $ = (id) => document.getElementById(id);
const esc = (valor) => String(valor == null ? '' : valor).replace(/[&<>"']/g, (caracter) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[caracter]));

const ETIQUETA = {
  'ENTRADA': 'Entrada',
  'SALIDA': 'Salida',
  'AJUSTE+': 'Ajuste (+)',
  'AJUSTE-': 'Ajuste (-)'
};
const SIGNO = { 'ENTRADA': 1, 'AJUSTE+': 1, 'SALIDA': -1, 'AJUSTE-': -1 };
let datosReporte = [];

function mostrarError(texto) {
  $('mensaje').textContent = texto;
  $('mensaje').className = 'mensaje mal';
}

function limpiarMensaje() {
  $('mensaje').textContent = '';
  $('mensaje').className = 'mensaje';
}

function fechaLocal() {
  const ahora = new Date();
  return [ahora.getFullYear(), String(ahora.getMonth() + 1).padStart(2, '0'), String(ahora.getDate()).padStart(2, '0')].join('-');
}
const HOY = fechaLocal();
$('fecha_inicio').max = HOY;
$('fecha_hasta').max = HOY;

// El esquema usa productos.id_producto, no productos.codigo.
function cargarProductos() {
  return fetch(API_MOV + '?catalogos=1')
    .then((respuesta) => {
      if (!respuesta.ok) throw new Error('No se pudo consultar el catálogo.');
      return respuesta.json();
    })
    .then((catalogos) => {
      const productos = Array.isArray(catalogos.productos) ? catalogos.productos : [];
      $('codigo').innerHTML = '<option value="">Todos los productos</option>' + productos.map((producto) => {
        const id = producto.id_producto ?? producto.codigo;
        const descripcion = producto.descripcion || producto.producto || 'Producto';
        if (id == null) return '';
        return '<option value="' + esc(id) + '">' + esc(id) + ' - ' + esc(descripcion) + '</option>';
      }).join('');
    })
    .catch((error) => {
      console.error('Error al cargar productos:', error);
      mostrarError('No se pudo cargar la lista de productos.');
    });
}

function calcularSaldos(datos) {
  const saldos = Object.create(null);
  const acumulados = Object.create(null);
  // La consulta llega de más reciente a más antiguo; se calcula al revés.
  datos.slice().reverse().forEach((movimiento) => {
    const producto = movimiento.codigo;
    acumulados[producto] = (acumulados[producto] || 0) +
      (SIGNO[movimiento.tipo] || 0) * Number(movimiento.cantidad || 0);
    saldos[movimiento.id_movimiento] = acumulados[producto];
  });
  return saldos;
}

function pintar(datos) {
  datosReporte = Array.isArray(datos) ? datos : [];
  const saldos = calcularSaldos(datosReporte);
  const cuerpo = $('tablaReporte_datos');

  cuerpo.innerHTML = datosReporte.length
    ? datosReporte.map((movimiento) => '<tr>' +
        '<td>' + esc(movimiento.fecha) + '</td>' +
        '<td>' + esc(ETIQUETA[movimiento.tipo] || movimiento.tipo) + '</td>' +
        '<td>' + esc(movimiento.producto) + '</td>' +
        '<td>' + esc(movimiento.cantidad) + '</td>' +
        '<td>' + esc(movimiento.tercero) + '</td>' +
        '<td>' + esc(movimiento.comentario) + '</td>' +
        '<td>' + esc(saldos[movimiento.id_movimiento]) + '</td>' +
      '</tr>').join('')
    : '<tr><td colspan="7" class="vacio">No hay movimientos con esos filtros.</td></tr>';

  const totales = { 'ENTRADA': 0, 'SALIDA': 0, 'AJUSTE+': 0, 'AJUSTE-': 0 };
  datosReporte.forEach((movimiento) => {
    if (Object.prototype.hasOwnProperty.call(totales, movimiento.tipo)) {
      totales[movimiento.tipo] += Number(movimiento.cantidad || 0);
    }
  });
  const neto = totales['ENTRADA'] + totales['AJUSTE+'] - totales['SALIDA'] - totales['AJUSTE-'];
  const resumen = $('totales');
  if (resumen) {
    resumen.textContent = 'Movimientos: ' + datosReporte.length +
      ' | Entradas: ' + totales['ENTRADA'] +
      ' | Salidas: ' + totales['SALIDA'] +
      ' | Ajustes (+): ' + totales['AJUSTE+'] +
      ' | Ajustes (-): ' + totales['AJUSTE-'] +
      ' | Neto del período: ' + neto;
  }
}

function consultar() {
  limpiarMensaje();
  const parametros = new URLSearchParams();
  if ($('codigo').value) parametros.set('codigo', $('codigo').value);
  if ($('fecha_inicio').value) parametros.set('desde', $('fecha_inicio').value);
  if ($('fecha_hasta').value) parametros.set('hasta', $('fecha_hasta').value);

  const consulta = parametros.toString();
  $('mensaje').textContent = 'Cargando reporte…';
  $('mensaje').className = 'mensaje';

  return fetch(API_REP + (consulta ? '?' + consulta : ''))
    .then((respuesta) => respuesta.json().then((contenido) => {
      if (!respuesta.ok) throw new Error(contenido.error || 'No se pudo cargar el reporte.');
      return contenido;
    }))
    .then((datos) => {
      pintar(datos);
      limpiarMensaje();
    })
    .catch((error) => {
      console.error('Error al consultar el reporte:', error);
      datosReporte = [];
      $('tablaReporte_datos').innerHTML = '<tr><td colspan="7" class="vacio">Ocurrió un error al consultar el reporte.</td></tr>';
      const resumen = $('totales');
      if (resumen) resumen.textContent = '';
      mostrarError(error.message || 'No se pudo cargar el reporte.');
    });
}

function validarFechas() {
  const desde = $('fecha_inicio').value;
  const hasta = $('fecha_hasta').value;
  $('fecha_inicio').max = hasta && hasta < HOY ? hasta : HOY;
  $('fecha_hasta').min = desde || '';

  if ((desde && desde > HOY) || (hasta && hasta > HOY)) {
    mostrarError('Las fechas no pueden ser posteriores a hoy.');
    return;
  }
  if (desde && hasta && desde > hasta) {
    mostrarError('La fecha "desde" no puede ser posterior a "hasta".');
    return;
  }
  consultar();
}

function exportarCSV() {
  if (!datosReporte.length) {
    mostrarError('No hay datos para exportar.');
    return;
  }
  const saldos = calcularSaldos(datosReporte);
  const filas = [
    ['Fecha', 'Movimiento', 'Producto', 'Cantidad', 'Proveedor / Cliente', 'Comentario', 'Total'],
    ...datosReporte.map((movimiento) => [
      movimiento.fecha,
      ETIQUETA[movimiento.tipo] || movimiento.tipo,
      movimiento.producto,
      movimiento.cantidad,
      movimiento.tercero,
      movimiento.comentario,
      saldos[movimiento.id_movimiento]
    ])
  ];
  const csv = '\uFEFF' + filas.map((fila) => fila.map((valor) =>
    '"' + String(valor == null ? '' : valor).replace(/"/g, '""') + '"'
  ).join(';')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = 'reporte-inventario-' + HOY + '.csv';
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  URL.revokeObjectURL(url);
}

$('codigo').addEventListener('change', consultar);
$('fecha_inicio').addEventListener('change', validarFechas);
$('fecha_hasta').addEventListener('change', validarFechas);
$('export').addEventListener('click', exportarCSV);
$('limpiar').addEventListener('click', () => {
  $('codigo').value = '';
  $('fecha_inicio').value = '';
  $('fecha_hasta').value = '';
  $('fecha_inicio').max = HOY;
  $('fecha_hasta').min = '';
  consultar();
});

// Primero carga las opciones del filtro y luego muestra el reporte completo.
cargarProductos().then(consultar);
