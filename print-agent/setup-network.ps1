# Lets this laptop talk to BOTH networks:
#   - cafe Wi-Fi / internet (192.168.18.x)
#   - the LAN kitchen printer (192.168.1.87)
# Safe to run more than once. If the internet stops working, it rolls back.

$name = "Wi-Fi"
$printerIp = "192.168.1.87"
$extraIp = "192.168.1.50"

function Rollback {
    Write-Host "Undoing changes (back to automatic Wi-Fi)..." -ForegroundColor Yellow
    Get-NetIPAddress -InterfaceAlias $name -AddressFamily IPv4 -ErrorAction SilentlyContinue | Remove-NetIPAddress -Confirm:$false -ErrorAction SilentlyContinue
    Get-NetRoute -InterfaceAlias $name -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object { $_.DestinationPrefix -eq "0.0.0.0/0" } | Remove-NetRoute -Confirm:$false -ErrorAction SilentlyContinue
    Set-NetIPInterface -InterfaceAlias $name -AddressFamily IPv4 -Dhcp Enabled
    Set-DnsClientServerAddress -InterfaceAlias $name -ResetServerAddresses
    Restart-NetAdapter -Name $name
}

if ($args -contains "undo") {
    Rollback
    Write-Host "Done. Wi-Fi is automatic again." -ForegroundColor Green
    exit
}

$dhcp = (Get-NetIPInterface -InterfaceAlias $name -AddressFamily IPv4).Dhcp

if ($dhcp -eq "Enabled") {
    $cfg = Get-NetIPConfiguration -InterfaceAlias $name
    $ip = @($cfg.IPv4Address)[0].IPAddress
    $prefix = @($cfg.IPv4Address)[0].PrefixLength
    $gw = $cfg.IPv4DefaultGateway.NextHop

    if (-not $ip -or -not $gw) {
        Write-Host "Wi-Fi is not connected properly. Connect to the cafe Wi-Fi first, then run this again." -ForegroundColor Red
        exit
    }

    Write-Host "Current Wi-Fi address: $ip  Gateway: $gw" -ForegroundColor Cyan

    Set-NetIPInterface -InterfaceAlias $name -AddressFamily IPv4 -Dhcp Disabled
    Get-NetIPAddress -InterfaceAlias $name -AddressFamily IPv4 -ErrorAction SilentlyContinue | Remove-NetIPAddress -Confirm:$false -ErrorAction SilentlyContinue
    Get-NetRoute -InterfaceAlias $name -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object { $_.DestinationPrefix -eq "0.0.0.0/0" } | Remove-NetRoute -Confirm:$false -ErrorAction SilentlyContinue

    New-NetIPAddress -InterfaceAlias $name -IPAddress $ip -PrefixLength $prefix -DefaultGateway $gw | Out-Null
    Set-DnsClientServerAddress -InterfaceAlias $name -ServerAddresses 8.8.8.8, 1.1.1.1
} else {
    Write-Host "Wi-Fi is already set to a fixed address." -ForegroundColor Cyan
}

$hasExtra = Get-NetIPAddress -InterfaceAlias $name -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object { $_.IPAddress -eq $extraIp }
if (-not $hasExtra) {
    New-NetIPAddress -InterfaceAlias $name -IPAddress $extraIp -PrefixLength 24 | Out-Null
}

Write-Host "Waiting for the printer-network address to become ready..."
for ($i = 0; $i -lt 20; $i++) {
    $state = (Get-NetIPAddress -IPAddress $extraIp -ErrorAction SilentlyContinue).AddressState
    if ($state -eq "Preferred") { break }
    Start-Sleep -Seconds 1
}

Write-Host ""
Get-NetIPAddress -InterfaceAlias $name -AddressFamily IPv4 | Select-Object IPAddress, PrefixLength, AddressState | Format-Table

$netOk = Test-Connection -ComputerName 8.8.8.8 -Count 2 -Quiet
if (-not $netOk) {
    Write-Host "Internet test FAILED." -ForegroundColor Red
    Rollback
    Write-Host "Rolled back. Nothing was changed permanently." -ForegroundColor Yellow
    exit
}
Write-Host "Internet: OK" -ForegroundColor Green

$pingOk = Test-Connection -ComputerName $printerIp -Count 3 -Quiet
if ($pingOk) {
    Write-Host "Printer ping ($printerIp): OK" -ForegroundColor Green
} else {
    Write-Host "Printer ping ($printerIp): NO REPLY. Check: printer ON, its LAN cable plugged into the router." -ForegroundColor Red
}

$portOk = Test-NetConnection -ComputerName $printerIp -Port 9100 -WarningAction SilentlyContinue
if ($portOk.TcpTestSucceeded) {
    Write-Host "Printer port 9100: OK  -> kitchen printing should work now." -ForegroundColor Green
} else {
    Write-Host "Printer port 9100: NOT reachable." -ForegroundColor Red
}
