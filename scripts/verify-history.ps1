#requires -Version 7.0
# A second implementation for fictional data only. No scanner modules or filename
# rules are imported. Git enumerates the commits, addresses and full tree of each.
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$gitExe = (Get-Command git -CommandType Application | Select-Object -First 1).Source
$nodeExe = (Get-Command node -CommandType Application | Select-Object -First 1).Source
$cli = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../history/cli.ts')).Path
$base = (Resolve-Path -LiteralPath ([IO.Path]::GetTempPath())).Path.TrimEnd([IO.Path]::DirectorySeparatorChar)
$leaf = 'publicpeek-verify-' + [Guid]::NewGuid().ToString('N')
$root = Join-Path $base $leaf
$relay = '24680+sample-check@users.noreply.github.com'
$earlier = 'history-check@example.invalid'
$other = 'second-check@example.invalid'
$markers = @('.env.check', '東京/旧名.pem', 'credentials.archive', 'shared/.npmrc')
$encoding = [Text.UTF8Encoding]::new($false)
$cases = 0

function Invoke-LocalTool([string]$Exe, [string[]]$Arguments, [int]$Expected = 0,
  [string]$Author = $relay, [string]$Committer = $relay) {
  $settings = [Diagnostics.ProcessStartInfo]::new()
  $settings.FileName = $Exe
  $settings.WorkingDirectory = $repo
  $settings.UseShellExecute = $false
  $settings.CreateNoWindow = $true
  $settings.RedirectStandardOutput = $true
  $settings.RedirectStandardError = $true
  $settings.StandardOutputEncoding = $encoding
  $settings.StandardErrorEncoding = $encoding
  foreach ($argument in $Arguments) { $settings.ArgumentList.Add($argument) }
  $settings.Environment.Clear()
  $settings.Environment['PATH'] = $env:PATH
  if ($IsWindows) { $settings.Environment['SystemRoot'] = $env:SystemRoot }
  $settings.Environment['GIT_CONFIG_GLOBAL'] = if ($IsWindows) { 'NUL' } else { '/dev/null' }
  $settings.Environment['GIT_CONFIG_NOSYSTEM'] = '1'
  $settings.Environment['GIT_TERMINAL_PROMPT'] = '0'
  $settings.Environment['GIT_ALLOW_PROTOCOL'] = ''
  $settings.Environment['GIT_NO_LAZY_FETCH'] = '1'
  $settings.Environment['GIT_AUTHOR_NAME'] = 'Fixture Sentinel'
  $settings.Environment['GIT_COMMITTER_NAME'] = 'Test Sentinel'
  $settings.Environment['GIT_AUTHOR_EMAIL'] = $Author
  $settings.Environment['GIT_COMMITTER_EMAIL'] = $Committer
  $settings.Environment['GIT_AUTHOR_DATE'] = '2026-04-04T00:00:00Z'
  $settings.Environment['GIT_COMMITTER_DATE'] = '2026-04-04T00:00:00Z'
  $process = [Diagnostics.Process]::Start($settings)
  try {
    $stdout = $process.StandardOutput.ReadToEndAsync()
    $stderr = $process.StandardError.ReadToEndAsync()
    if (!$process.WaitForExit(30000)) { $process.Kill(); throw 'Fixture tool timed out.' }
    if ($process.ExitCode -ne $Expected -or ($Exe -eq $nodeExe -and $stderr.Result)) {
      throw 'Unexpected verification process status or diagnostic.'
    }
    return $stdout.Result.TrimEnd([char]10, [char]13)
  } finally { $process.Dispose() }
}

function Read-FixtureGit([string[]]$Arguments) {
  Invoke-LocalTool $gitExe $Arguments
}
function Add-FixtureFile([string]$Name, [string]$Value = 'Sentinel payload') {
  $target = Join-Path $repo $Name
  [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($target))
  [IO.File]::WriteAllText($target, $Value, $encoding)
}
function Save-Fixture([string]$Author = $relay, [string]$Committer = $relay) {
  $null = Read-FixtureGit @('add', '-Af', '--', '.')
  $null = Invoke-LocalTool $gitExe @('commit', '-qm', 'Sentinel subject') 0 $Author $Committer
}
function Get-Inventory {
  # Record files and directories including the index, refs, reflogs, objects and worktree.
  $rows = foreach ($item in Get-ChildItem -Force -LiteralPath $repo -Recurse | Sort-Object FullName) {
    # A directory listing can cache a stale Windows timestamp just after a commit.
    $item.Refresh()
    $digest = if ($item.PSIsContainer) { '-' } else { (Get-FileHash -LiteralPath $item.FullName).Hash }
    $item.FullName + ' ' + $item.Attributes + ' ' + $item.LastWriteTimeUtc.Ticks + ' ' + $digest
  }
  return ($rows -join [char]10)
}
function Get-AddressClass([string]$Address) {
  if ($Address -ceq $relay) { return 'githubNoreply' }
  if ($Address -cin @($earlier, $other)) { return 'other' }
  throw 'Unexpected test identity.'
}
function Confirm-Comparison([string]$Case, [string]$Problem = '') {
  $limited = $Problem -eq 'commitLimit'
  $arguments = @($cli, '--json', $repo)
  if ($limited) { $arguments += @('--max-commits', '1') }
  $expectedExit = if ($Problem) { 2 } else { 0 }
  $before = Get-Inventory
  if ((Get-Inventory) -cne $before) { throw 'Fixture is changing before the scan.' }
  $raw = Invoke-LocalTool $nodeExe $arguments $expectedExit
  if ((Get-Inventory) -cne $before) { throw 'Repository state changed.' }
  if ($raw -match 'Sentinel|publicpeek-verify|@|\.env|\.pem|\.npmrc|credentials\.|[a-f0-9]{40}|東京|[A-Za-z]:\\') {
    throw 'Unexpected output field.'
  }
  $report = $raw | ConvertFrom-Json
  if ($Problem) {
    if ($report.status -cne 'incomplete' -or $report.issues.code -cnotcontains $Problem) { throw 'Missing warning.' }
  } elseif ($report.status -cne 'complete' -or $report.issues.Count) { throw 'Incomplete fixture check.' }
  $rev = if ($limited) { @('rev-list', '-1', 'HEAD') } else { @('rev-list', 'HEAD') }
  $ids = @((Read-FixtureGit $rev).Split([char]10, [StringSplitOptions]::RemoveEmptyEntries))
  $paths = [Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
  $addresses = [Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
  $counts = @{author = @{other=0; githubNoreply=0}; committer = @{other=0; githubNoreply=0}}
  $tipPaths = @()
  $tipEmails = @()
  foreach ($id in $ids) {
    $emails = (Read-FixtureGit @('show', '--no-patch', '--format=%ae%x00%ce', $id)).Split([char]0)
    $names = (Read-FixtureGit @('ls-tree', '-r', '-z', '--name-only', $id)).Split([char]0, [StringSplitOptions]::RemoveEmptyEntries)
    $author = Get-AddressClass $emails[0]
    $committer = Get-AddressClass $emails[1]
    $counts.author[$author]++
    $counts.committer[$committer]++
    foreach ($email in $emails) { [void]$addresses.Add($email) }
    $matchesAtCommit = @($names | Where-Object { $_ -cin $markers })
    foreach ($name in $matchesAtCommit) { [void]$paths.Add($name) }
    if ($id -ceq $ids[0]) {
      $tipPaths = $matchesAtCommit
      $tipEmails = $emails
      $current = $report.current
      if ($current.author -cne $author -or $current.committer -cne $committer -or
          $current.trackedFiles -ne $names.Count -or $current.sensitivePaths -ne $tipPaths.Count -or
          $current.submoduleLinks -ne 0) { throw 'Current snapshot mismatch.' }
    }
  }
  $history = $report.historyIncludingHead
  foreach ($role in @('author', 'committer')) {
    foreach ($class in @('other', 'githubNoreply')) {
      if ($counts[$role][$class] -ne $history.$role.$class) { throw 'Role mismatch.' }
    }
    if ($history.$role.unknown) { throw 'Unknown address classification.' }
  }
  $rest = @($addresses | Where-Object { $_ -cnotin $tipEmails })
  if ($report.schemaVersion -ne 1 -or $report.commitsExamined -ne $ids.Count -or
      $history.distinctSensitivePaths -ne $paths.Count -or
      $history.sensitivePathsAbsentFromHead -ne @($paths | Where-Object { $_ -cnotin $tipPaths }).Count -or
      $history.distinctOtherAddresses -ne @($addresses | Where-Object { $_ -cne $relay }).Count -or
      $history.otherAddressesAbsentFromHead -ne @($rest | Where-Object { $_ -cne $relay }).Count -or
      $history.distinctGithubNoreplyAddresses -ne @($addresses | Where-Object { $_ -ceq $relay }).Count -or
      $history.githubNoreplyAddressesAbsentFromHead -ne @($rest | Where-Object { $_ -ceq $relay }).Count) {
    throw 'Aggregate mismatch.'
  }
  $script:cases++
  Write-Output ("PASS  {0}  (commits {1}, distinct sensitive paths {2})" -f $Case, $ids.Count, $paths.Count)
}

[void](New-Item -Type Directory -Path $root)
try {
  $repo = Join-Path $root 'comparison'
  [void](New-Item -Type Directory -Path $repo)
  $null = Read-FixtureGit @('init', '--template=', '-q', '-b', 'main')
  Add-FixtureFile 'README.md' 'First'
  Save-Fixture
  Add-FixtureFile 'README.md' 'Second'
  Save-Fixture
  $control = Read-FixtureGit @('rev-parse', 'HEAD^{tree}')
  Confirm-Comparison 'Noreply control'

  $repo = Join-Path $root 'example'
  [void](New-Item -Type Directory -Path $repo)
  $null = Read-FixtureGit @('init', '--template=', '-q', '-b', 'main')
  Add-FixtureFile 'README.md' 'First'
  Add-FixtureFile $markers[0]
  Save-Fixture $earlier $earlier
  Confirm-Comparison 'Before deletion'
  $null = Read-FixtureGit @('rm', '-q', '--', $markers[0])
  Add-FixtureFile 'README.md' 'Second'
  Save-Fixture
  if ($control -cne (Read-FixtureGit @('rev-parse', 'HEAD^{tree}'))) { throw 'Control trees differ.' }
  Confirm-Comparison 'After deletion and switch'
  $null = Read-FixtureGit @('switch', '-qc', 'topic')
  Add-FixtureFile $markers[1]
  Save-Fixture $earlier $relay
  Confirm-Comparison 'Unicode and author only'
  $unicode = Read-FixtureGit @('rev-parse', 'HEAD')
  $null = Read-FixtureGit @('mv', $markers[1], 'renamed.txt')
  Add-FixtureFile $markers[2]
  Save-Fixture $relay $other
  Confirm-Comparison 'Rename and committer only'
  $null = Read-FixtureGit @('tag', 'isolated')
  $null = Read-FixtureGit @('switch', '-q', 'main')
  Add-FixtureFile $markers[3]
  Save-Fixture
  Confirm-Comparison 'Unmerged branch and tag excluded'
  $null = Read-FixtureGit @('merge', '--no-ff', '-qm', 'Sentinel merge', 'topic')
  $merge = Read-FixtureGit @('rev-parse', 'HEAD')
  Confirm-Comparison 'Both merge parents'
  $null = Read-FixtureGit @('switch', '--detach', '-q', $unicode)
  Confirm-Comparison 'Detached tip'
  $null = Read-FixtureGit @('switch', '-q', 'main')
  Add-FixtureFile $markers[0]
  $null = Read-FixtureGit @('add', '-f', '--', $markers[0])
  Add-FixtureFile $markers[1]
  Add-FixtureFile 'README.md' 'Unstaged'
  Confirm-Comparison 'Dirty index and working tree'
  Confirm-Comparison 'Explicit limit' 'commitLimit'
  Add-FixtureFile '.git/shallow' ($merge + [char]10)
  Confirm-Comparison 'Shallow boundary' 'shallow'
  Write-Output ("{0} independent comparisons passed. All repository inventories matched." -f $cases)
} finally {
  $actual = (Resolve-Path -LiteralPath $root).Path
  if ($actual -cne $root -or (Split-Path -Parent $actual) -cne $base -or (Split-Path -Leaf $actual) -cne $leaf) {
    throw 'Unexpected temporary directory.'
  }
  Remove-Item -LiteralPath $actual -Recurse -Force
}
