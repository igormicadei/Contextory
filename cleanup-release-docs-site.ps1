[CmdletBinding()]
param(
  [ValidateSet('Both', 'Workspace', 'Release')]
  [string]$Scope = 'Workspace',
  [string]$ReleaseRoot,
  [switch]$Apply,
  [Alias('StopDocsPreview')]
  [switch]$StopConsumers
)

# Dry run: .\cleanup-release-docs-site.ps1
# Apply after review: .\cleanup-release-docs-site.ps1 -Apply
# Stop only OS-verified consumers after explicit authorization: .\cleanup-release-docs-site.ps1 -Apply -StopConsumers

$ErrorActionPreference = 'Stop'

$workspaceRoot = [IO.Path]::GetFullPath($PSScriptRoot)
$relativeTarget = '.documentation\site'
$allTargets = [Collections.Generic.List[object]]::new()
$allTargets.Add([pscustomobject]@{
  Name = 'Workspace'
  RepositoryRoot = $workspaceRoot
  ExpectedRoot = $workspaceRoot
  RelativeTarget = $relativeTarget
  ExpectedTarget = Join-Path $workspaceRoot $relativeTarget
})

if (-not [string]::IsNullOrWhiteSpace($ReleaseRoot)) {
  $releaseRootPath = [IO.Path]::GetFullPath($ReleaseRoot)
  if ([string]::Equals($releaseRootPath, $workspaceRoot, [StringComparison]::OrdinalIgnoreCase)) {
    throw 'ReleaseRoot must identify a separate Git checkout.'
  }
  $allTargets.Add([pscustomobject]@{
    Name = 'Release'
    RepositoryRoot = $releaseRootPath
    ExpectedRoot = $releaseRootPath
    RelativeTarget = $relativeTarget
    ExpectedTarget = Join-Path $releaseRootPath $relativeTarget
  })
}

if ($Scope -in @('Both', 'Release') -and [string]::IsNullOrWhiteSpace($ReleaseRoot)) {
  throw "Pass -ReleaseRoot with the exact release checkout path when Scope is '$Scope'."
}

$targets = switch ($Scope) {
  'Workspace' { @($allTargets | Where-Object Name -eq 'Workspace') }
  'Release' { @($allTargets | Where-Object Name -eq 'Release') }
  default { $allTargets }
}

$planned = [Collections.Generic.List[object]]::new()
$preflightErrors = [Collections.Generic.List[string]]::new()

if (-not ('ContextoryRestartManager' -as [type])) {
  $restartManagerSource = @'
using System;
using System.Collections.Generic;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;

public sealed class ContextoryProcessHolder {
  public int ProcessId;
  public string AppName;
  public string ServiceName;
}

public static class ContextoryRestartManager {
  [StructLayout(LayoutKind.Sequential)]
  private struct RmUniqueProcess {
    public int ProcessId;
    public System.Runtime.InteropServices.ComTypes.FILETIME StartTime;
  }

  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  private struct RmProcessInfo {
    public RmUniqueProcess Process;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 256)] public string AppName;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 64)] public string ServiceName;
    public int ApplicationType;
    public uint AppStatus;
    public uint SessionId;
    [MarshalAs(UnmanagedType.Bool)] public bool Restartable;
  }

  [DllImport("rstrtmgr.dll", CharSet = CharSet.Unicode)]
  private static extern int RmStartSession(out uint handle, int flags, StringBuilder key);
  [DllImport("rstrtmgr.dll", CharSet = CharSet.Unicode)]
  private static extern int RmRegisterResources(uint handle, uint fileCount,
    [In, MarshalAs(UnmanagedType.LPArray, ArraySubType = UnmanagedType.LPWStr)] string[] files,
    uint appCount, IntPtr apps, uint serviceCount, IntPtr services);
  [DllImport("rstrtmgr.dll")]
  private static extern int RmGetList(uint handle, out uint needed, ref uint count,
    [In, Out] RmProcessInfo[] apps, ref uint rebootReasons);
  [DllImport("rstrtmgr.dll")]
  private static extern int RmEndSession(uint handle);

  public static ContextoryProcessHolder[] Find(string[] paths, out int errorCode) {
    errorCode = 0;
    var holders = new Dictionary<int, ContextoryProcessHolder>();
    var resources = (paths ?? Array.Empty<string>())
      .Where(p => !String.IsNullOrWhiteSpace(p))
      .Distinct(StringComparer.OrdinalIgnoreCase)
      .ToArray();

    for (int offset = 0; offset < resources.Length; offset += 256) {
      var batch = resources.Skip(offset).Take(256).ToArray();
      uint handle;
      int rc = RmStartSession(out handle, 0, new StringBuilder(33));
      if (rc != 0) { errorCode = errorCode == 0 ? rc : errorCode; continue; }
      try {
        rc = RmRegisterResources(handle, (uint)batch.Length, batch, 0, IntPtr.Zero, 0, IntPtr.Zero);
        if (rc != 0) { errorCode = errorCode == 0 ? rc : errorCode; continue; }
        uint needed, count = 0, reasons = 0;
        rc = RmGetList(handle, out needed, ref count, null, ref reasons);
        if (rc == 234 && needed > 0) {
          var apps = new RmProcessInfo[needed];
          count = needed;
          rc = RmGetList(handle, out needed, ref count, apps, ref reasons);
          if (rc == 0) {
            for (int i = 0; i < count; i++) {
              var app = apps[i];
              holders[app.Process.ProcessId] = new ContextoryProcessHolder {
                ProcessId = app.Process.ProcessId,
                AppName = app.AppName ?? String.Empty,
                ServiceName = app.ServiceName ?? String.Empty
              };
            }
          }
        }
        if (rc != 0) errorCode = errorCode == 0 ? rc : errorCode;
      }
      finally { RmEndSession(handle); }
    }
    return holders.Values.ToArray();
  }
}
'@
  Add-Type -TypeDefinition $restartManagerSource -ErrorAction Stop
}

function Get-ConsumerSnapshot {
  param(
    [Parameter(Mandatory)] [string[]]$Files
  )

  $probeError = 0
  $holders = @([ContextoryRestartManager]::Find([string[]]$Files, [ref]$probeError))
  $processes = @{}
  foreach ($holder in $holders) {
    $processes[[int]$holder.ProcessId] = [pscustomobject]@{
      ProcessId = [int]$holder.ProcessId
      AppName = $holder.AppName
      ServiceName = $holder.ServiceName
      FromRestartManager = $true
    }
  }

  $consumers = foreach ($holder in $processes.Values) {
    $process = Get-CimInstance -ClassName Win32_Process -Filter "ProcessId = $($holder.ProcessId)" -ErrorAction SilentlyContinue
    if (-not $process) {
      [pscustomobject]@{
        ProcessId = $holder.ProcessId
        Name = $holder.AppName
        Role = 'Unknown; process details unavailable'
        CommandLine = ''
        CreationDate = ''
        ServiceName = [string]$holder.ServiceName
        ConfirmedByRestartManager = [bool]$holder.FromRestartManager
        ProbeFiles = @($Files)
      }
      continue
    }

    $commandLine = [string]$process.CommandLine
    $protected = $holder.ServiceName -or
      $process.Name -match '^(?i:Code\.exe|codex\.exe|node_repl\.exe|codex-windows-sandbox-service\.exe|explorer\.exe|powershell\.exe|pwsh\.exe|cmd\.exe|conhost\.exe|WindowsTerminal\.exe|OpenConsole\.exe|devenv\.exe|System|services\.exe|svchost\.exe|wininit\.exe|winlogon\.exe|lsass\.exe|csrss\.exe|smss\.exe)$' -or
      ($process.Name -ieq 'node.exe' -and $commandLine -match '(?i)(service\.mjs|analysis-worker\.mjs|mcp-proxy\.mjs)')
    $role = if ($protected) { 'Protected editor/service/system process; never stop' }
      elseif ($holder.FromRestartManager) { 'Verified target consumer' }
      else { 'Unknown or unrelated process; do not stop' }

    [pscustomobject]@{
      ProcessId = [int]$process.ProcessId
      Name = $process.Name
      Role = $role
      CommandLine = $commandLine
      CreationDate = [string]$process.CreationDate
      ServiceName = [string]$holder.ServiceName
      ConfirmedByRestartManager = [bool]$holder.FromRestartManager
      ProbeFiles = @($Files)
    }
  }

  [pscustomobject]@{
    ProbeError = $probeError
    ProbeFiles = @($Files)
    Consumers = @($consumers | Sort-Object ProcessId -Unique)
  }
}

function Get-TargetProbePaths {
  param([Parameter(Mandatory)] [string]$Target)

  # Restart Manager reports file consumers. Register the directory as well as
  # the stable manifest path so the inaccessible-directory preflight can still
  # find a known consumer before it attempts recursive traversal.
  @(
    [IO.Path]::GetFullPath($Target)
    [IO.Path]::GetFullPath((Join-Path $Target 'manifest.json'))
  )
}

function Assert-ConsumerStillUsesTarget {
  param(
    [Parameter(Mandatory)] [string]$Target,
    [Parameter(Mandatory)] [pscustomobject]$Consumer,
    [Parameter(Mandatory)] [string[]]$ProbeFiles
  )

  $paths = if ($ProbeFiles.Count -gt 0) { $ProbeFiles } else { Get-TargetProbePaths -Target $Target }
  $snapshot = Get-ConsumerSnapshot -Files $paths
  if ($snapshot.ProbeError -ne 0) {
    throw "Cannot recheck Windows process holders for $Target (Windows error $($snapshot.ProbeError)); refusing to stop a process."
  }
  $current = @($snapshot.Consumers | Where-Object {
    $_.ProcessId -eq $Consumer.ProcessId -and
      $_.Role -eq 'Verified target consumer' -and
      $_.ConfirmedByRestartManager
  })
  if ($current.Count -eq 0) { return $false }
  return $true
}

function Stop-ConfirmedTargetConsumer {
  param(
    [Parameter(Mandatory)] [string]$Target,
    [Parameter(Mandatory)] [pscustomobject]$Consumer,
    [Parameter(Mandatory)] [string[]]$ProbeFiles
  )

  if (-not (Assert-ConsumerStillUsesTarget -Target $Target -Consumer $Consumer -ProbeFiles $ProbeFiles)) {
    return [pscustomobject]@{ Stopped = $false; Message = "PID $($Consumer.ProcessId) no longer uses $Target; left it running." }
  }
  $current = Get-CimInstance -ClassName Win32_Process -Filter "ProcessId = $($Consumer.ProcessId)" -ErrorAction SilentlyContinue
  if (-not $current) {
    return [pscustomobject]@{ Stopped = $false; Message = "PID $($Consumer.ProcessId) exited before it could be stopped." }
  }
  if ($current.Name -ne $Consumer.Name -or
      -not [string]::Equals([string]$current.CommandLine, [string]$Consumer.CommandLine, [StringComparison]::OrdinalIgnoreCase) -or
      -not [string]::Equals([string]$current.CreationDate, [string]$Consumer.CreationDate, [StringComparison]::OrdinalIgnoreCase) -or
      $Consumer.Role -ne 'Verified target consumer') {
    throw "Process identity changed for PID $($Consumer.ProcessId); no process was stopped."
  }
  if (-not $Consumer.ConfirmedByRestartManager) {
    throw "Windows did not verify PID $($Consumer.ProcessId) as a holder of the reviewed target; refusing to stop it."
  }
  if ($Consumer.ServiceName -or
      $current.Name -match '^(?i:Code\.exe|codex\.exe|node_repl\.exe|codex-windows-sandbox-service\.exe|explorer\.exe|powershell\.exe|pwsh\.exe|cmd\.exe|conhost\.exe|WindowsTerminal\.exe|OpenConsole\.exe|devenv\.exe|System|services\.exe|svchost\.exe|wininit\.exe|winlogon\.exe|lsass\.exe|csrss\.exe|smss\.exe)$' -or
      ($current.Name -ieq 'node.exe' -and $current.CommandLine -match '(?i)(service\.mjs|analysis-worker\.mjs|mcp-proxy\.mjs)')) {
    throw "PID $($Consumer.ProcessId) is a protected editor, service or system process; refusing to stop it."
  }

  $process = Get-Process -Id $Consumer.ProcessId -ErrorAction Stop
  $null = $process.CloseMainWindow()
  [void]$process.WaitForExit(5000)
  if ($process.HasExited) {
    return [pscustomobject]@{ Stopped = $true; Message = "Stopped verified documentation target consumer PID $($Consumer.ProcessId) ($($Consumer.Name)) gracefully." }
  }
  if (-not $process.HasExited) {
    $current = Get-CimInstance -ClassName Win32_Process -Filter "ProcessId = $($Consumer.ProcessId)" -ErrorAction SilentlyContinue
    if (-not $current) {
      return [pscustomobject]@{ Stopped = $true; Message = "Verified target consumer PID $($Consumer.ProcessId) exited after the graceful close request." }
    }
    if ($current.Name -ne $Consumer.Name -or
        -not [string]::Equals([string]$current.CommandLine, [string]$Consumer.CommandLine, [StringComparison]::OrdinalIgnoreCase) -or
        -not [string]::Equals([string]$current.CreationDate, [string]$Consumer.CreationDate, [StringComparison]::OrdinalIgnoreCase) -or
        -not (Assert-ConsumerStillUsesTarget -Target $Target -Consumer $Consumer -ProbeFiles $ProbeFiles)) {
      throw "PID $($Consumer.ProcessId) no longer matches the verified target consumer identity; refusing to force-stop it."
    }
    $expected = "FORCE-STOP-DOCS-CONSUMER-$($Consumer.ProcessId)"
    $confirmation = Read-Host "Force-stop the verified documentation target consumer PID $($Consumer.ProcessId) ($($Consumer.Name)); type $expected"
    if ($confirmation -cne $expected) {
      throw "Process stop confirmation did not match for PID $($Consumer.ProcessId); no files were removed."
    }
    # Recheck both PID identity and target use after the prompt, immediately
    # before terminating the same process object. This avoids PID-reuse races.
    $current = Get-CimInstance -ClassName Win32_Process -Filter "ProcessId = $($Consumer.ProcessId)" -ErrorAction SilentlyContinue
    if (-not $current -or
        $current.Name -ne $Consumer.Name -or
        -not [string]::Equals([string]$current.CommandLine, [string]$Consumer.CommandLine, [StringComparison]::OrdinalIgnoreCase) -or
        -not [string]::Equals([string]$current.CreationDate, [string]$Consumer.CreationDate, [StringComparison]::OrdinalIgnoreCase) -or
        -not (Assert-ConsumerStillUsesTarget -Target $Target -Consumer $Consumer -ProbeFiles $ProbeFiles)) {
      throw "PID $($Consumer.ProcessId) changed or stopped using the target after confirmation; refusing to force-stop it."
    }
    $process.Kill()
    [void]$process.WaitForExit(5000)
  }
  if (-not $process.HasExited) {
    throw "Documentation target consumer PID $($Consumer.ProcessId) is still running; no files were removed."
  }
  return [pscustomobject]@{ Stopped = $true; Message = "Stopped verified documentation target consumer PID $($Consumer.ProcessId) ($($Consumer.Name))." }
}

function Stop-AuthorizedTargetConsumers {
  param(
    [Parameter(Mandatory)] [string]$Target,
    [Parameter(Mandatory)] [pscustomobject]$Snapshot,
    [Parameter(Mandatory)] [Collections.Generic.List[int]]$StoppedPids
  )

  if ($Snapshot.ProbeError -ne 0) {
    throw "Cannot verify Windows process holders for $Target (Windows error $($Snapshot.ProbeError)); no process was stopped and no files were removed."
  }
  $unidentified = @($Snapshot.Consumers | Where-Object {
    $_.Role -ne 'Verified target consumer'
  })
  if ($unidentified.Count -gt 0) {
    $details = ($unidentified | ForEach-Object { "PID $($_.ProcessId) $($_.Name): $($_.Role)" }) -join '; '
    throw "Cannot stop a protected or unidentified process: $details. No files were removed."
  }

  foreach ($consumer in $Snapshot.Consumers) {
    $expected = "STOP-DOCS-CONSUMER-$($consumer.ProcessId)"
    $confirmation = Read-Host "Target $Target is used by PID $($consumer.ProcessId) ($($consumer.Name)); type $expected to close this verified consumer"
    if ($confirmation -cne $expected) {
      throw "Process-stop confirmation did not match for PID $($consumer.ProcessId); no files were removed."
    }
    $stopResult = Stop-ConfirmedTargetConsumer -Target $Target -Consumer $consumer -ProbeFiles $Snapshot.ProbeFiles
    Write-Output $stopResult.Message
    if ($stopResult.Stopped) { $StoppedPids.Add([int]$consumer.ProcessId) }
  }

  $afterStop = Get-ConsumerSnapshot -Files $Snapshot.ProbeFiles
  if ($afterStop.ProbeError -ne 0) {
    throw "Cannot recheck Windows process holders for $Target (Windows error $($afterStop.ProbeError)); no files were removed."
  }
  if ($afterStop.Consumers.Count -gt 0) {
    $pids = ($afterStop.Consumers | ForEach-Object { $_.ProcessId }) -join ', '
    throw "A process still uses $Target after the authorized process stop (PID(s) $pids); no files were removed."
  }
  return $afterStop
}

foreach ($item in $targets) {
  $consumerSnapshot = $null
  $stoppedConsumerPids = [Collections.Generic.List[int]]::new()
  try {
    $repositoryRoot = [IO.Path]::GetFullPath($item.RepositoryRoot)
    $expectedRoot = [IO.Path]::GetFullPath($item.ExpectedRoot)
    $target = [IO.Path]::GetFullPath((Join-Path $repositoryRoot $item.RelativeTarget))
    $expectedTarget = [IO.Path]::GetFullPath($item.ExpectedTarget)

    if ($repositoryRoot -ne $expectedRoot -or $target -ne $expectedTarget) {
      throw 'Resolved paths do not match the reviewed checkout and target.'
    }
    if (-not (Test-Path -LiteralPath $repositoryRoot -PathType Container)) {
      if ($item.Name -eq 'Release') {
        Write-Output "Release checkout is already absent; skipping: $repositoryRoot"
        continue
      }
      throw "Git checkout is missing: $repositoryRoot"
    }

    $actualRoot = (& git -C $repositoryRoot rev-parse --show-toplevel 2>&1 | Out-String).Trim()
    if ($LASTEXITCODE -ne 0 -or [IO.Path]::GetFullPath($actualRoot) -ne $expectedRoot) {
      throw 'The target is not inside the expected Git checkout.'
    }
    $targetItem = $null
    try {
      $targetItem = Get-Item -LiteralPath $target -Force -ErrorAction Stop
    }
    catch {
      $isMissing = $_.Exception -is [System.Management.Automation.ItemNotFoundException] -or
        $_.FullyQualifiedErrorId -match '(?i)(PathNotFound|ItemNotFound)'
      if ($isMissing) {
        Write-Output "Generated documentation site is already absent: $target"
        continue
      }
      $consumerSnapshot = Get-ConsumerSnapshot -Files (Get-TargetProbePaths -Target $target)
      if ($Apply -and $StopConsumers -and $consumerSnapshot.ProbeError -eq 0 -and $consumerSnapshot.Consumers.Count -gt 0) {
        $consumerSnapshot = Stop-AuthorizedTargetConsumers -Target $target -Snapshot $consumerSnapshot -StoppedPids $stoppedConsumerPids
        $targetItem = Get-Item -LiteralPath $target -Force -ErrorAction Stop
      }
      else {
        $consumerSummary = if ($consumerSnapshot.ProbeError -ne 0) {
          "Windows process inspection failed with error $($consumerSnapshot.ProbeError); no process was stopped."
        }
        elseif ($consumerSnapshot.Consumers.Count -gt 0) {
          $details = ($consumerSnapshot.Consumers | ForEach-Object { "PID $($_.ProcessId) $($_.Name): $($_.Role)" }) -join '; '
          "Windows verified target consumer(s): $details. Apply with -StopConsumers only after reviewing the exact PIDs."
        }
        else {
          'Windows found no process using the target or its manifest; process stopping cannot resolve this access denial.'
        }
        throw "Cannot access generated documentation path ${target}: $($_.Exception.Message) $consumerSummary No files were removed."
      }
    }

    if (-not $consumerSnapshot) {
      $consumerSnapshot = Get-ConsumerSnapshot -Files (Get-TargetProbePaths -Target $target)
    }
    if ($Apply -and $StopConsumers -and $consumerSnapshot.Consumers.Count -gt 0) {
      $consumerSnapshot = Stop-AuthorizedTargetConsumers -Target $target -Snapshot $consumerSnapshot -StoppedPids $stoppedConsumerPids
    }

    if (($targetItem.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) {
      throw 'The generated site path is a reparse point; refusing cleanup.'
    }

    $manifestRelative = Join-Path $item.RelativeTarget 'manifest.json'
    & git -C $repositoryRoot check-ignore --quiet -- $manifestRelative
    if ($LASTEXITCODE -ne 0) {
      throw 'The generated site manifest is not ignored by Git; refusing cleanup.'
    }

    $tracked = @(& git -C $repositoryRoot ls-files -- $item.RelativeTarget)
    if ($LASTEXITCODE -ne 0 -or $tracked.Count -gt 0) {
      throw 'The generated site contains tracked files; refusing cleanup.'
    }

    $manifest = Join-Path $target 'manifest.json'
    if (-not (Test-Path -LiteralPath $manifest -PathType Leaf)) {
      throw 'The reviewed generated site manifest is missing or inaccessible; refusing cleanup.'
    }

    $entries = @(Get-ChildItem -LiteralPath $target -Force -Recurse -ErrorAction Stop)
    if ($entries | Where-Object {
        $_.Name -eq '.git' -or
        (($_.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0)
      }) {
      throw 'The generated site contains nested Git metadata or reparse points; refusing cleanup.'
    }

    $files = @($entries | Where-Object { -not $_.PSIsContainer })
    $bytes = ($files | Measure-Object -Property Length -Sum).Sum
    if ($null -eq $bytes) { $bytes = 0 }
    $consumerSnapshot = Get-ConsumerSnapshot -Files @($files | ForEach-Object FullName)

    $plannedConsumers = @($consumerSnapshot.Consumers | ForEach-Object {
      $consumer = $_ | Select-Object *
      $consumer | Add-Member -NotePropertyName Target -NotePropertyValue $target -Force
      $consumer
    })

    $planned.Add([pscustomobject]@{
      RepositoryRoot = $repositoryRoot
      Target = $target
      FileCount = $files.Count
      LogicalBytes = $bytes
      ConsumerProbeError = $consumerSnapshot.ProbeError
      Consumers = $plannedConsumers
    })
  }
  catch {
    $message = $_.Exception.Message
    if ($consumerSnapshot -and $consumerSnapshot.ProbeError -ne 0) {
      if ($stoppedConsumerPids.Count -eq 0) {
        $message += " Windows could not inspect file-holding processes (error $($consumerSnapshot.ProbeError)); this does not confirm a process lock, and no process was stopped."
      }
      else {
        $message += " Windows still could not inspect file-holding processes (error $($consumerSnapshot.ProbeError)) after the authorized preview stop; this does not confirm a process lock."
      }
    }
    if ($consumerSnapshot -and $consumerSnapshot.Consumers.Count -gt 0) {
      $details = ($consumerSnapshot.Consumers | ForEach-Object { "PID $($_.ProcessId) $($_.Name): $($_.Role) [$($_.CommandLine)]" }) -join '; '
      $message += " Detected consumers: $details."
    }
    if ($stoppedConsumerPids.Count -gt 0) {
      $pids = $stoppedConsumerPids -join ', '
      $message += " Stopped verified target consumer PID(s) $pids, but cleanup preflight still failed; no documentation site was removed."
    }
    $preflightErrors.Add("$($item.ExpectedTarget): $message")
  }
}

if ($preflightErrors.Count -gt 0) {
  foreach ($problem in $preflightErrors) {
    Write-Error $problem -ErrorAction Continue
  }
  throw 'Preflight failed; no documentation sites were removed.'
}

if ($planned.Count -eq 0) {
  Write-Output "All generated documentation sites in scope '$Scope' are already absent."
  return
}

if (-not $Apply) {
  Write-Output "TargetScope=$Scope"
  foreach ($item in $planned) {
    Write-Output "DRY RUN: would remove $($item.Target)"
    Write-Output "Files=$($item.FileCount); logicalBytes=$($item.LogicalBytes)"
    if ($item.ConsumerProbeError -ne 0) {
      Write-Output "Process lock inspection unavailable (Windows error $($item.ConsumerProbeError)); no process was stopped."
    }
    elseif ($item.Consumers.Count -eq 0) {
      Write-Output 'ActiveConsumers=none detected'
    }
    else {
      foreach ($consumer in $item.Consumers) {
        Write-Output "ActiveConsumer target=$($item.Target); PID=$($consumer.ProcessId); process=$($consumer.Name); role=$($consumer.Role); command=$($consumer.CommandLine)"
      }
    }
  }
  Write-Output 'Review the exact paths and process list. A Windows-verified target consumer can be stopped before site traversal only with -Apply -StopConsumers; protected or unidentified processes block cleanup. -StopDocsPreview remains an alias. Workspace targets the checkout containing this script. To target a separate release checkout, pass its exact path with -ReleaseRoot and select -Scope Release or Both.'
  return
}

$probeFailures = @($planned | Where-Object { $_.ConsumerProbeError -ne 0 })
if ($probeFailures.Count -gt 0) {
  $details = ($probeFailures | ForEach-Object { "$($_.Target) (Windows error $($_.ConsumerProbeError))" }) -join '; '
  throw "Cannot verify file-holding processes for: $details. No process was stopped and no documentation site was removed."
}

$allConsumers = @($planned | ForEach-Object { $_.Consumers } | Where-Object { $_ })
$unknownConsumers = @($allConsumers | Where-Object { $_.Role -ne 'Verified target consumer' })
if ($unknownConsumers.Count -gt 0) {
  $details = ($unknownConsumers | ForEach-Object { "PID $($_.ProcessId) $($_.Name): $($_.Role)" }) -join '; '
  throw "Cleanup is blocked by a protected or unidentified process: $details. Close it manually; no process was stopped and no site was removed."
}

$verifiedConsumers = @($allConsumers | Sort-Object Target, ProcessId -Unique)
if ($verifiedConsumers.Count -gt 0 -and -not $StopConsumers) {
  $pids = ($verifiedConsumers | ForEach-Object { "PID $($_.ProcessId) $($_.Name)" }) -join ', '
  throw "Verified process(es) are using the target: $pids. Rerun with -Apply -StopConsumers after reviewing the exact process list."
}

$confirmation = Read-Host 'Confirm the listed generated documentation sites may be removed; type REMOVE-GENERATED-DOCUMENTATION-SITES'
if ($confirmation -cne 'REMOVE-GENERATED-DOCUMENTATION-SITES') {
  throw 'Confirmation did not match. No files were removed.'
}

foreach ($consumer in $verifiedConsumers) {
  $expected = "STOP-DOCS-CONSUMER-$($consumer.ProcessId)"
  $consumerConfirmation = Read-Host "Close verified target consumer PID $($consumer.ProcessId) ($($consumer.Name)) for $($consumer.Target); type $expected"
  if ($consumerConfirmation -cne $expected) {
    throw "Process-stop confirmation did not match for PID $($consumer.ProcessId); no files were removed."
  }
  $stopResult = Stop-ConfirmedTargetConsumer -Target $consumer.Target -Consumer $consumer -ProbeFiles $consumer.ProbeFiles
  Write-Output $stopResult.Message
}

foreach ($item in $planned) {
  $currentFiles = @(Get-ChildItem -LiteralPath $item.Target -Force -Recurse -File -ErrorAction Stop | ForEach-Object FullName)
  $finalConsumerSnapshot = Get-ConsumerSnapshot -Files $currentFiles
  if ($finalConsumerSnapshot.ProbeError -ne 0) {
    throw "Cannot recheck process holders for $($item.Target) (Windows error $($finalConsumerSnapshot.ProbeError)); site was not removed."
  }
  if ($finalConsumerSnapshot.Consumers.Count -gt 0) {
    $pids = ($finalConsumerSnapshot.Consumers | ForEach-Object { $_.ProcessId }) -join ', '
    throw "A process still uses $($item.Target) (PID(s) $pids); site was not removed."
  }

  Remove-Item -LiteralPath $item.Target -Recurse -Force
  if (Test-Path -LiteralPath $item.Target) {
    throw "Generated site still exists after cleanup: $($item.Target)"
  }
  Write-Output "Removed generated documentation output: $($item.Target)"
}
