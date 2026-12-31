param([string]$Executable, [ValidatePattern('^[A-Za-z0-9_-]+$')][string]$HostName = 'vscode', [string]$ExtensionPath, [switch]$StartPaused, [switch]$MultiRoot, [switch]$DelayedStartup, [string]$ReportDirectory)
$ErrorActionPreference = 'Stop'
$taskRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
if (-not $ExtensionPath) { $ExtensionPath = $taskRoot }
if (-not $Executable) {
  & node (Join-Path $PSScriptRoot 'prepare-debug.mjs')
  if ($LASTEXITCODE -ne 0) { throw 'Could not prepare isolated VS Code.' }
  $Executable = Join-Path $taskRoot '.contextory-local\debug-runtime-1.145.3\Code.exe'
}
if (-not (Test-Path -LiteralPath $Executable)) { throw "Host executable not found: $Executable" }
$taskLocal = Join-Path $taskRoot '.contextory-local'
$taskScratch = Join-Path $taskLocal 'host-smoke'
foreach ($taskParent in @($taskLocal, $taskScratch)) {
  if (Test-Path -LiteralPath $taskParent) {
    $taskItem = Get-Item -LiteralPath $taskParent -Force
    if (-not $taskItem.PSIsContainer -or ($taskItem.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw "Unsafe smoke output directory: $taskParent" }
  } else {
    New-Item -ItemType Directory -Path $taskParent | Out-Null
  }
}
$taskDirectory = Join-Path $taskScratch ($HostName + '-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $taskDirectory | Out-Null
try {
  $taskWorkspace = Join-Path $taskDirectory 'workspace'
  New-Item -ItemType Directory -Path (Join-Path $taskWorkspace '.vscode') -Force | Out-Null
  New-Item -ItemType Directory -Path (Join-Path $taskDirectory 'user\User') -Force | Out-Null
  $taskNode = (Get-Command node).Source
  @{ 'security.workspace.trust.enabled' = $false; 'extensions.autoUpdate' = $false; 'update.mode' = 'none'; 'workbench.startupEditor' = 'none' } | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $taskDirectory 'user\User\settings.json') -Encoding UTF8
  @{ 'contextory.nodeExecutable' = $taskNode; 'files.autoSave' = 'off'; 'contextory.restartAfterSetup' = 'never' } | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $taskWorkspace '.vscode\settings.json') -Encoding UTF8
  if ($StartPaused) {
    @{ 'contextory.nodeExecutable' = $taskNode; 'contextory.autoConnect' = $false; 'files.autoSave' = 'off'; 'contextory.restartAfterSetup' = 'never' } | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $taskWorkspace '.vscode\settings.json') -Encoding UTF8
  }
  if ($DelayedStartup) {
    if ($StartPaused -or $MultiRoot) { throw 'DelayedStartup is a separate single-project scenario.' }
    @{ 'contextory.nodeExecutable' = 'contextory-unavailable-node'; 'files.autoSave' = 'off'; 'contextory.restartAfterSetup' = 'never' } | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $taskWorkspace '.vscode\settings.json') -Encoding UTF8
    @{ 'security.workspace.trust.enabled' = $false; 'extensions.autoUpdate' = $false; 'update.mode' = 'none'; 'workbench.startupEditor' = 'none'; 'contextory.nodeExecutable' = 'contextory-unavailable-node' } | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $taskDirectory 'user\User\settings.json') -Encoding UTF8
  }
  'function start(ok:boolean){if(ok){next()}else{fallback()}} function next(){} function fallback(){}' | Set-Content -LiteralPath (Join-Path $taskWorkspace 'main.ts') -Encoding UTF8
  if (-not $ReportDirectory) { $ReportDirectory = Join-Path $taskLocal 'host-reports' }
  $taskReport = Join-Path $ReportDirectory ('host-' + $HostName + '.json')
  $taskTest = Join-Path $taskRoot 'tests\host\smoke.cjs'
  if ($MultiRoot) {
    $taskSecond = Join-Path $taskDirectory 'second'
    New-Item -ItemType Directory -Path (Join-Path $taskSecond '.vscode') -Force | Out-Null
    @{ 'contextory.autoConnect' = $false; 'contextory.checks' = @(@{ id = 'beta'; name = 'Beta'; executable = $taskNode; args = @('-e', 'process.exit(0)') }) } | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $taskSecond '.vscode\settings.json') -Encoding UTF8
    'export function start(){return "beta"}' | Set-Content -LiteralPath (Join-Path $taskSecond 'main.ts') -Encoding UTF8
    $taskWorkspaceFile = Join-Path $taskDirectory 'projects.code-workspace'
    @{ folders = @(@{ path = $taskWorkspace; name = 'Alpha' }, @{ path = $taskSecond; name = 'Beta' }); settings = @{ 'contextory.nodeExecutable' = $taskNode; 'contextory.restartAfterSetup' = 'never' } } | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $taskWorkspaceFile -Encoding UTF8
    $taskWorkspace = $taskWorkspaceFile
    $taskTest = Join-Path $taskRoot 'tests\host\workspace.cjs'
    $taskReport = Join-Path $ReportDirectory ('host-' + $HostName + '-multi-root.json')
  }
  $taskArguments = @('--new-window', '--skip-welcome', '--skip-release-notes', '--disable-extensions', '--disable-updates', '--disable-gpu', '--no-sandbox',
    '--user-data-dir', ('"' + (Join-Path $taskDirectory 'user') + '"'), '--extensions-dir', ('"' + (Join-Path $taskDirectory 'extensions') + '"'),
    ('--extensionDevelopmentPath="' + $ExtensionPath + '"'), ('--extensionTestsPath="' + $taskTest + '"'), ('"' + $taskWorkspace + '"'))
  $taskArguments += @('--extensionDevelopmentPath="' + (Join-Path $taskRoot 'tests\host\agents\codex') + '"', '--extensionDevelopmentPath="' + (Join-Path $taskRoot 'tests\host\agents\claude') + '"')
  $taskEnvironment = @{}
  try {
    foreach ($taskVariable in (Get-ChildItem Env: | Where-Object { $_.Name -like 'VSCODE_*' -or $_.Name -eq 'ELECTRON_RUN_AS_NODE' -or $_.Name -in @('CONTEXTORY_SMOKE_REPORT', 'CONTEXTORY_SMOKE_NODE', 'CONTEXTORY_SMOKE_DELAYED') })) { $taskEnvironment[$taskVariable.Name] = $taskVariable.Value; [Environment]::SetEnvironmentVariable($taskVariable.Name, $null, 'Process') }
    $env:CONTEXTORY_SMOKE_REPORT = $taskReport
    $env:CONTEXTORY_SMOKE_NODE = $taskNode
    $env:CONTEXTORY_SMOKE_DELAYED = $(if ($DelayedStartup) { '1' } else { '0' })
    $taskStarted = [DateTime]::UtcNow
    $taskProcess = Start-Process -FilePath $Executable -ArgumentList $taskArguments -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $taskDirectory 'stdout.log') -RedirectStandardError (Join-Path $taskDirectory 'stderr.log')
  } finally {
    [Environment]::SetEnvironmentVariable('CONTEXTORY_SMOKE_REPORT', $null, 'Process')
    [Environment]::SetEnvironmentVariable('CONTEXTORY_SMOKE_NODE', $null, 'Process')
    [Environment]::SetEnvironmentVariable('CONTEXTORY_SMOKE_DELAYED', $null, 'Process')
    foreach ($taskVariableName in $taskEnvironment.Keys) { [Environment]::SetEnvironmentVariable($taskVariableName, $taskEnvironment[$taskVariableName], 'Process') }
  }
  while (-not $taskProcess.WaitForExit(500)) {
    if (([DateTime]::UtcNow - $taskStarted).TotalSeconds -gt 120) { & taskkill.exe /PID $taskProcess.Id /T /F | Out-Null; throw 'Host test timed out.' }
  }
  if (-not (Test-Path -LiteralPath $taskReport)) { throw 'Host did not write a report.' }
  $taskResult = Get-Content -Raw -LiteralPath $taskReport | ConvertFrom-Json
  if ([DateTime]::Parse($taskResult.recordedAt).ToUniversalTime() -lt $taskStarted.AddSeconds(-1)) { throw 'Host report is stale.' }
  $taskResult | ConvertTo-Json -Depth 5
  if (-not $taskResult.passed) { throw 'Host smoke failed.' }
} catch {
  foreach ($taskLog in @('stdout.log', 'stderr.log')) {
    $taskLogPath = Join-Path $taskDirectory $taskLog
    if (Test-Path -LiteralPath $taskLogPath -PathType Leaf) {
      Get-Content -LiteralPath $taskLogPath -Tail 20 | ForEach-Object {
        Write-Warning ("{0} {1}" -f $taskLog, $_.Substring(0, [Math]::Min(500, $_.Length)))
      }
    }
  }
  throw
} finally {
  if ($taskProcess) { $taskProcess.Dispose() }
  $taskResolved = Get-Item -LiteralPath $taskDirectory -Force
  $taskResolvedParent = Get-Item -LiteralPath $taskScratch -Force
  $taskResolvedLocal = Get-Item -LiteralPath $taskLocal -Force
  if ($taskResolved.Parent.FullName -ne $taskScratch -or
      ($taskResolvedParent.Attributes -band [IO.FileAttributes]::ReparsePoint) -or
      ($taskResolvedLocal.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw "Smoke output is outside the expected directory: $taskDirectory" }
  if ($taskResolved.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "Smoke output became a link: $taskDirectory" }
  for ($taskRetry = 0; $taskRetry -lt 8; $taskRetry++) {
    try {
      Remove-Item -LiteralPath $taskResolved.FullName -Recurse -Force
      break
    } catch {
      if ($taskRetry -eq 7) { throw }
      Start-Sleep -Milliseconds (250 * ($taskRetry + 1))
    }
  }
}
