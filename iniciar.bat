@echo off
title Job Match ATS

echo ===================================================
echo             Job Match ATS - Open Source
echo ===================================================
echo.

where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERRO] Node.js nao encontrado!
    echo Baixe e instale o Node.js em: https://nodejs.org/
    pause
    exit /b
)

if not exist "node_modules\" (
    echo Instalando dependencias do projeto, aguarde...
    call npm install --legacy-peer-deps
    echo.
)

if not exist ".env" (
    echo Criando arquivo de configuracao .env...
    if exist ".env.example" (
        copy ".env.example" ".env" > nul
    )
    echo.
    echo ATENCAO: Abra o arquivo .env com o Bloco de Notas e insira sua chave GEMINI_API_KEY.
    echo.
)

echo Iniciando o servidor local...
call npm run dev -- --open 2>&1 | findstr /V /C:"The plugin \"vite-tsconfig-paths\" is detected" /C:"Vite now supports tsconfig paths resolution"

pause
