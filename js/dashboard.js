/* ==========================================================
   dashboard.js  -  Pide los datos a php/dashboard.php y los pinta
   Si el servidor falla se muestra un aviso (ya no se usan datos falsos).
   ========================================================== */
const $ = (id) => document.getElementById(id);   // atajo para buscar elementos

// Evita que texto de la base de datos se interprete como HTML
const limpiar = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Nombres legibles de cada tipo de movimiento
const ETIQUETA = { 'ENTRADA': 'Entrada', 'SALIDA': 'Salida', 'AJUSTE+': 'Ajuste (+)', 'AJUSTE-': 'Ajuste (-)' };

// Fecha de hoy en el encabezado
$('hoy').textContent = new Date().toLocaleDateString('es-PA',
  { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

// Pinta todos los datos recibidos
function pintar(d) {
  $('existencia').textContent = d.existencia;
  $('productos').textContent  = d.productos;
  $('entradas').textContent   = '+' + d.entradas;
  $('salidas').textContent    = '-' + d.salidas;
  $('ajustes').textContent    = (d.ajustes > 0 ? '+' : '') + d.ajustes;   // el negativo ya trae su signo

  // Resumen general
  $('clientes').textContent    = d.clientes;
  $('proveedores').textContent = d.proveedores;
  $('movimientos').textContent = d.movimientos;
  $('agotados').textContent    = d.agotados;

  // Lista de poco stock
  $('bajo').innerHTML = d.bajo.length
    ? d.bajo.map(p => `<li><span>${limpiar(p.descripcion)}</span><b>${limpiar(p.existencia)}</b></li>`).join('')
    : '<li class="vacio">Todo el inventario tiene existencia suficiente.</li>';

  // Existencia de cada producto
  $('existencias').innerHTML = d.existencias.length
    ? d.existencias.map(p => `<tr><td>${limpiar(p.id_producto)}</td><td>${limpiar(p.descripcion)}</td>
        <td>${limpiar(p.marca)}</td><td>${limpiar(p.unidad)}</td><td>${limpiar(p.existencia)}</td></tr>`).join('')
    : '<tr><td colspan="5" class="vacio">Aún no hay productos. Registre uno para comenzar.</td></tr>';

  // Tabla de ultimos movimientos
  $('ultimos').innerHTML = d.ultimos.length
    ? d.ultimos.map(m => `<tr><td>${limpiar(m.fecha)}</td><td>${limpiar(ETIQUETA[m.tipo] || m.tipo)}</td>
        <td>${limpiar(m.producto)}</td><td>${limpiar(m.cantidad)}</td><td>${limpiar(m.comentario)}</td></tr>`).join('')
    : '<tr><td colspan="5" class="vacio">Aún no hay movimientos. Registre una entrada para comenzar.</td></tr>';
}

// Pedir los datos al servidor
fetch('php/dashboard.php')
  .then(r => r.json())
  .then(d => { if (d.error) throw new Error(d.error); pintar(d); })
  .catch(e => {
    console.error('Error en el dashboard:', e);
    $('aviso').textContent = 'No se pudieron cargar los datos. Revise la conexión con el servidor y la base de datos.';
    $('aviso').className = 'mensaje mal';
  });
