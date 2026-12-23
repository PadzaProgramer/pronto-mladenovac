@echo off
setlocal
cd /d "%~dp0"
echo Pronto - privatni Telegram test. Koristi novog bota iz @BotFather.
echo Token se ne prikazuje dok ga unosis. Nalepi ga i pritisni Enter.
powershell.exe -NoProfile -Command "$s=Read-Host 'Token bota' -AsSecureString; $env:TELEGRAM_TOKEN=[Net.NetworkCredential]::new('', $s).Password; if(Test-Path '.\node.exe'){ & '.\node.exe' '.\orders\telegram.mjs' }else{ node '.\orders\telegram.mjs' }"
pause
