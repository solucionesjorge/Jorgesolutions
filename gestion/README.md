# Soluciones Jorge — Gestión Empresarial

Primera versión: especificación aprobada para desarrollo aislado. No desplegar ni usar datos reales hasta completar pruebas, autenticación y almacenamiento persistente.

## Flujo diario
- Una laptop; ventas y facturas manuales durante el día.
- Al cierre, operador registra cada factura por número, fecha, productos y cantidades; búsqueda por nombre, modelo o referencia. Evitar duplicados por número de factura.
- Confirmar pago completo (efectivo/transferencia); importes contables en USD, conversión manual, sin crédito.
- Validar existencias; descontar stock una sola vez al confirmar. Registrar entradas y ajustes con trazabilidad. Devoluciones de clientes y proveedores pospuestas a una futura versión.
- Conciliar efectivo contado con saldo esperado; registrar diferencias sin borrar historial.
- Publicar existencias una vez al día, sin precios ni costos en API pública; reintento seguro si falla conexión.
- Alerta con stock <= 3; lista de reposición y solicitudes de piezas no disponibles.

## Permisos
- Propietario: administración, precios, costos, ganancias, usuarios, retiros y ajustes.
- Operador: registrar ventas y cierre, consultar precio de venta y existencias; no cambiar precios ni ver costos o ganancias.
- Inversionista: lectura únicamente, limitada a lotes autorizados o negocio completo según permisos del propietario.
- Cliente público: catálogo y disponibilidad, sin datos financieros ni personales.

## Finanzas
Registrar saldo inicial contado por caja/cuenta, ingresos, gastos, compras, aportes, retiros y transferencias internas (no son ingresos/gastos). Separar efectivo, bancos, inventario al costo, ventas, costo de ventas y ganancias. Guardar costo unitario al vender; no recalcular ventas históricas si cambia el costo. Usar centavos enteros. Costos de compra manuales; importación/aduana detallada fuera de primera versión.
Cierre: saldo inicial + entradas - salidas = esperado; diferencia = contado - esperado. Ganancia operativa = ventas - costo de ventas - gastos registrados. No confundir reinversión o retiro con gasto. Informes por período y lote de inversión.

## Arquitectura y seguridad
Servidor actual Node.js con catálogo JSON y autenticación de administrador único. Nuevo módulo aislado requiere roles verificados en servidor, credenciales individuales, sesión segura, CSRF, registros auditables y almacenamiento transaccional persistente (evaluar SQLite local y sincronización HTTPS autenticada con servidor). No almacenar datos reales ni secretos en GitHub público. No depender de almacenamiento efímero de Render. Copias de respaldo y prueba de restauración. Cola local durable con identificadores únicos, sincronización idempotente, manejo de conflictos y cierre pendiente visible. No prometer disponibilidad en tiempo real; mostrar fecha de última sincronización.
Reutilizar catálogo mediante identificador estable; no duplicar referencias compatibles sin validar compatibilidad. Inventario inicial a partir del recuento físico, sin asumir cantidades.
Facturas digitales vinculadas a manuales; impresión/PDF futuro; etiquetas existentes y búsqueda por nombre inicialmente. Sin recordatorios de garantía.

## Pruebas de aceptación
Venta de 2 de 10 deja 8; repetir factura no descuenta otra vez; stock insuficiente se rechaza; al llegar a 3 alerta; diferencia de caja visible; transferencia interna conserva total; retiro no altera ganancia; operador e inversionista no pueden acceder a datos fuera de permisos; desconexión/reintento no duplica ventas; respaldo restaurable; API pública no revela datos privados.

## Activación controlada de sincronización (pendiente de instalación)
- Mantener GESTION_SYNC_ENABLED=0 en producción hasta aprobar la instalación local y la conciliación del inventario físico.
- Confirmar que DATA_DIR en Render apunta a un disco persistente montado y respaldar el catálogo antes de habilitar cambios. La sola existencia de la variable no demuestra persistencia.
- Generar una credencial aleatoria de 32 bytes o más localmente (por ejemplo, con Node.js crypto.randomBytes(32)); introducirla como GESTION_SYNC_SECRET en Render y en la configuración privada de la laptop. Nunca en GitHub, HTML, chats ni registros.
- Configurar GESTION_SYNC_ORIGIN con el dominio HTTPS definitivo sin redirección. Verificarlo antes de activar.
- Vincular los identificadores locales con los identificadores reales del catálogo; comprobar referencias y cantidades contra recuento físico. No importar existencias ficticias.
- Probar primero en un entorno de ensayo con datos desechables. Verificar rechazo sin credencial, reintento tras pérdida de conexión, conservación de precios, respaldo y restauración.
- La aplicación local actual sigue siendo una demostración con credenciales temporales y receptor simulado. No habilitar el endpoint en producción hasta sustituir esa configuración y verificar la instalación.
- Ante discrepancias, deshabilitar GESTION_SYNC_ENABLED y revisar catálogo y cola; no reenviar manualmente cierres antiguos ni restaurar sin conservar movimientos posteriores.


## Respaldo local y recuperación (demostración)
- Al cerrar la jornada, el servicio guarda un archivo bundle-*.json con estado contable y cola de sincronización. El panel indica si se guardó o si hubo un error. No equivale a una confirmación de recepción en la web.
- El archivo incluye una huella SHA-256 para detectar corrupción accidental, no cifrado ni autenticación del respaldo. Contiene datos privados: no enviarlo al catálogo, GitHub ni servicios públicos.
- Conservar una segunda copia en un dispositivo externo protegido y desconectarlo después de verificar la copia. No borrar el original al copiar. Un respaldo en la misma laptop no protege frente a pérdida del disco.
- Recuperar primero en una carpeta nueva con restoreBundle, nunca sobre la instalación activa. Mantener la sincronización deshabilitada durante la recuperación y conciliar movimientos posteriores y confirmaciones remotas antes de reactivarla.
- Antes de usar datos reales, falta configurar almacenamiento no temporal, usuarios individuales, protección de archivos en el sistema operativo y una prueba de restauración completa en la laptop. El servidor de demostración actual crea un directorio temporal por ejecución.
- Prueba inicial: instalar Node.js 22, obtener la rama gestion-empresarial, abrir una terminal en el repositorio y ejecutar `node gestion/http-demo-test.js`. Después ejecutar `node gestion/servidor-local-demo.js` y abrir únicamente la dirección local que muestra la terminal. Usar las credenciales temporales impresas allí y datos ficticios.


## Ensayo persistente en laptop Windows (Node.js 22)
En PowerShell, desde el repositorio de la rama gestion-empresarial:
```powershell
$env:SJ_DEMO_DATA_DIR = Join-Path $env:LOCALAPPDATA 'SolucionesJorge-Demo'
node gestion/servidor-local-demo.js
```
Abrir la URL 127.0.0.1 impresa en la terminal. El primer inicio genera tres contraseñas independientes (owner, operator, clerk); guardarlas en un gestor de contraseñas privado. Los reinicios reutilizan los hashes almacenados localmente. Cerrar con Ctrl+C. Si un apagón deja el archivo .running, verificar primero en el Administrador de tareas que el servidor anterior no está ejecutándose antes de eliminar exclusivamente ese archivo. Nunca eliminar demo-state.json ni accounts-demo.json para resolver el bloqueo.
Las pruebas automatizadas del reinicio y de credenciales independientes pasaron en GitHub; falta el ensayo físico de la laptop, la recuperación tras apagón abrupto, la gestión de cambios de contraseña y la validación del catálogo real. No utilizar datos reales. El modo de ensayo sigue simulando la publicación web.
