# 清理腾讯移动应用引擎 / 应用宝 (Androws) 进程与服务
# 需要管理员权限（Stop-Service / taskkill /T 对服务进程才有效）。
# 用法：右键 PowerShell → 以管理员身份运行 →
#   Set-ExecutionPolicy -Scope Process Bypass -Force; & "<repo>/scripts/cleanup-androws-admin.ps1"

# 提权守卫：非管理员运行时所有操作被 -ErrorAction SilentlyContinue 静默
# 吞掉、末尾仍打印「完成」误导用户（review MEDIUM finding）——先拦下。
$principal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  Write-Error "需要管理员权限：请右键 PowerShell 以管理员身份运行后再执行本脚本。"
  exit 1
}

$ErrorActionPreference = 'Continue'
Write-Host "==> 停止 Androws 服务..."
Stop-Service -Name AndrowsSvr -Force -ErrorAction SilentlyContinue
sc.exe stop AndrowsSvr 2>$null

$names = @(
  'AndrowsStore.exe',
  'AndrowsAssistant.exe',
  'AndrowsXyAcc.exe',
  'AndrowsDlSvr.exe',
  'AndrowsSvr.exe'
)
foreach ($n in $names) {
  Write-Host "==> taskkill $n ..."
  taskkill /F /IM $n /T 2>$null
}

# Androws 内置 WMPF 运行时（非桌面微信）
Get-CimInstance Win32_Process -Filter "Name='WeChatAppEx.exe'" -ErrorAction SilentlyContinue |
  Where-Object { $_.CommandLine -like '*Tencent\Androws*' } |
  ForEach-Object {
    Write-Host "==> kill Androws WeChatAppEx PID $($_.ProcessId)"
    taskkill /F /PID $_.ProcessId /T 2>$null
  }

Write-Host ""
Write-Host "剩余 Androws 进程:"
tasklist /FI "IMAGENAME eq Androws*" /FO TABLE
Write-Host "剩余 Androws WeChatAppEx（WMPF 运行时）:"
Get-CimInstance Win32_Process -Filter "Name='WeChatAppEx.exe'" -ErrorAction SilentlyContinue |
  Where-Object { $_.CommandLine -like '*Tencent\Androws*' } |
  Select-Object ProcessId, CommandLine | Format-Table -AutoSize
Write-Host "AndrowsSvr 服务状态:"
Get-Service -Name AndrowsSvr -ErrorAction SilentlyContinue | Format-Table Name, Status
Write-Host "完成。"
