/* ==========================================================
   dashboard.js  -  Pide los datos a php/dashboard.php y los pinta
   Si el servidor falla se muestra un aviso (ya no se usan datos falsos).
   ========================================================== */
const $ = (id) => document.getElementById(id);   // atajo para buscar elementos

// Evita que texto de la base de datos se interprete como HTML
// convierte caracteres especiales en codigos HTML (evita que el texto se interprete como codigo)
const limpiar = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Nombres legibles de cada tipo de movimiento
// traduce el tipo que guarda la base de datos a un nombre bonito para mostrar en pantalla
const ETIQUETA = { 'ENTRADA': 'Entrada', 'SALIDA': 'Salida', 'AJUSTE+': 'Ajuste (+)', 'AJUSTE-': 'Ajuste (-)' };

// Fecha de hoy en el encabezado
// escribimos la fecha de hoy en el encabezado, en espanol de Panama (es-PA) con dia de la semana, dia, mes y año
$('hoy').textContent = new Date().toLocaleDateString('es-PA',
  { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

// Pinta todos los datos recibidos
// recibe todos los datos que mando dashboard.php y los pone en cada parte de la pantalla
function pintar(d) {
  // tarjeta amarilla y lista de arriba: total de unidades, cantidad de productos, entradas, salidas y ajustes del mes
  $('existencia').textContent = d.existencia;
  $('productos').textContent  = d.productos;
  // las entradas llevan un + y las salidas un - delante
  $('entradas').textContent   = '+' + d.entradas;
  $('salidas').textContent    = '-' + d.salidas;
  // si el ajuste neto es positivo se le agrega el +, si es negativo ya trae su signo
  $('ajustes').textContent    = (d.ajustes > 0 ? '+' : '') + d.ajustes;   // el negativo ya trae su signo

  // Resumen general
  // panel Resumen general: clientes, proveedores, movimientos y productos agotados
  $('clientes').textContent    = d.clientes;
  $('proveedores').textContent = d.proveedores;
  $('movimientos').textContent = d.movimientos;
  $('agotados').textContent    = d.agotados;

  // lista de poco stock: una linea por producto con su existencia, o un mensaje si todo esta bien
  $('bajo').innerHTML = d.bajo.length
    // por cada producto de poco stock armamos un <li> con el nombre y la cantidad
    ? d.bajo.map(p => `<li><span>${limpiar(p.descripcion)}</span><b>${limpiar(p.existencia)}</b></li>`).join('')
    // mensaje cuando no hay productos con poca existencia
    : '<li class="vacio">Todo el inventario tiene existencia suficiente.</li>';

  // Existencia de cada producto
  // tabla de existencia por producto
  $('existencias').innerHTML = d.existencias.length
    // una fila por producto con id, descripcion, marca, unidad y existencia
    ? d.existencias.map(p => `<tr><td>${limpiar(p.id_producto)}</td><td>${limpiar(p.descripcion)}</td>
        <td>${limpiar(p.marca)}</td><td>${limpiar(p.unidad)}</td><td>${limpiar(p.existencia)}</td></tr>`).join('')
    // mensaje cuando aun no hay productos registrados
    : '<tr><td colspan="5" class="vacio">Aún no hay productos. Registre uno para comenzar.</td></tr>';

  // tabla de ultimos movimientos
  $('ultimos').innerHTML = d.ultimos.length
    // una fila por movimiento; ETIQUETA[m.tipo] || m.tipo usa el nombre bonito o el original si no esta en la lista
    ? d.ultimos.map(m => `<tr><td>${limpiar(m.fecha)}</td><td>${limpiar(ETIQUETA[m.tipo] || m.tipo)}</td>
        <td>${limpiar(m.producto)}</td><td>${limpiar(m.cantidad)}</td><td>${limpiar(m.comentario)}</td></tr>`).join('')
    // mensaje cuando todavia no hay movimientos
    : '<tr><td colspan="5" class="vacio">Aún no hay movimientos. Registre una entrada para comenzar.</td></tr>';
}

// Pedir los datos al servidor
// al abrir la pagina pedimos los datos al servidor (la ruta no lleva ../ porque index.html esta en la raiz)
fetch('php/dashboard.php')
  // convertimos la respuesta a objeto
  .then(r => r.json())
  // si el servidor mando un error lo lanzamos para que lo atrape el catch; si no, pintamos los datos
  .then(d => { if (d.error) throw new Error(d.error); pintar(d); })
  // si algo falla mostramos un aviso en rojo en la pagina y el detalle en la consola
  .catch(e => {
    console.error('Error en el dashboard:', e);
    $('aviso').textContent = 'No se pudieron cargar los datos. Revise la conexión con el servidor y la base de datos.';
    $('aviso').className = 'mensaje mal';
  });