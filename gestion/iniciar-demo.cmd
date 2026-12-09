@echo off
setlocal
title Soluciones Jorge - Gestion empresarial DEMO
where node >nul 2>&1
if errorlevel 1 (
 echo Instale Node.js 22 desde nodejs.org antes de continuar.
 pause
 exit /b 1
)
if not defined LOCALAPPDATA (
 echo No se encontro la carpeta de datos del usuario.
 pause
 exit /b 1
)
set "SJ_DEMO_DATA_DIR=%LOCALAPPDATA%\SolucionesJorge\GestionDemo"
echo SOLO ENSAYO - No introducir datos reales.
echo Datos locales: "%SJ_DEMO_DATA_DIR%"
echo Conserve las contrasenas iniciales de forma privada.
echo Abra la direccion local que se mostrara a continuacion.
node "%~dp0servidor-local-demo.js"
if errorlevel 1 (
 echo No se pudo iniciar. Revise el mensaje anterior.
 pause
 exit /b 1
)
endlocal
