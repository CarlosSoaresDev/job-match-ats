@echo off
title Job Match ATS

echo ===================================================
echo   Job Match ATS - Otimizador de Curriculos
echo ===================================================
echo.
echo   Status: OK (Sistema ativo e operante)
echo.
echo   O sistema abrira automaticamente no navegador.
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
)

call npm run dev -- --open 2>&1 | findstr /V /I /C:"dev" /C:"vite" /C:"ready" /C:"Local" /C:"Network" /C:"press" /C:"plugin" /C:"tsconfig" /C:"http"

pause
