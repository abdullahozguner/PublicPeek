# Reopen the report and static distribution downloads independently with .NET.
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$results = Join-Path $PSScriptRoot '../test-results'
function Find-ReportEvidence([string] $Name) {
  $files = @(Get-ChildItem -LiteralPath $results -Filter $Name -Recurse -File)
  if ($files.Count -ne 1) {throw "Run the complete browser tests to generate $Name."}
  return $files[0].FullName
}
function Assert-ReportArchive([string] $File, $Expected) {
  $zip = [IO.Compression.ZipFile]::OpenRead($File)
  $seen = [Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
  try {
    if ($zip.Entries.Count -ne $Expected.Count){throw 'Unexpected ZIP entry count.'}
    foreach ($entry in $zip.Entries) {
      if (!$Expected.ContainsKey($entry.FullName) -or !$seen.Add($entry.FullName)) {
        throw 'Unexpected or duplicate entry.'
      }
      $inputStream = $entry.Open()
      $memory = [IO.MemoryStream]::new()
      try {
        $inputStream.CopyTo($memory)
        $raw = $memory.ToArray()
        $original = $Expected[$entry.FullName]
        if ($entry.Length -ne $original.Length -or ![Linq.Enumerable]::SequenceEqual[byte]($raw,$original)) {
          throw 'A payload differs from the original bytes.'
        }
      } finally {
        $inputStream.Dispose()
        $memory.Dispose()
      }
    }
    Write-Output ("{0} matched {1} original files." -f [IO.Path]::GetFileName($File),$seen.Count)
  } finally {
    $zip.Dispose()
  }
}
$before = Find-ReportEvidence 'report-before.zip'
$after = Find-ReportEvidence 'report-after.zip'
if (!( [Linq.Enumerable]::SequenceEqual[byte]([IO.File]::ReadAllBytes($before),[IO.File]::ReadAllBytes($after)) )) {
  throw 'The complete ZIP changed after report replacement.'
}
$folder = Join-Path (Split-Path -Parent $before) 'orbit-kit'
$expected = [Collections.Generic.Dictionary[string,byte[]]]::new([StringComparer]::Ordinal)
foreach ($name in @('README.md','docs/usage.md','docs/changes.md','src/index.ts','src/clock.ts','src/styles.css','index.html','package.json','tsconfig.json')) {
  $expected.Add($name,[IO.File]::ReadAllBytes((Join-Path $folder $name)))
}
Assert-ReportArchive $before $expected
Assert-ReportArchive $after $expected
$expected.Clear()
Push-Location (Join-Path $PSScriptRoot '..')
try {
  $rows = node --input-type=module -e "import {fixture} from './src/sample.ts'; console.log(JSON.stringify(fixture))" | ConvertFrom-Json
  if ($LASTEXITCODE -ne 0 -or $rows.Count -ne 13) {throw 'Sample unavailable.'}
  foreach ($row in $rows) {
    if ($row[0] -cin @('.env.local','notes.md','public/texture.bin')) {continue}
    $expected.Add($row[0],[Text.Encoding]::UTF8.GetBytes($row[1]))
  }
  if ($expected.Count -ne 10) {throw 'Unexpected sample.'}
  Assert-ReportArchive (Find-ReportEvidence 'standalone.zip') $expected
  $baseline = Get-Content -LiteralPath 'docs/m2.1/demo.json' -Raw | ConvertFrom-Json -AsHashtable
  $baseline['limited'] = Get-Content -LiteralPath 'docs/m2.1/limited.json' -Raw | ConvertFrom-Json -AsHashtable
  foreach ($key in @('before','after','control','limited')) {
    $path = Find-ReportEvidence "$key.json"
    $actual = [IO.File]::ReadAllText($path) | ConvertFrom-Json -AsHashtable
    $reference = $baseline[$key]
    if ($reference.version -cne '0.2.1' -or $actual.version -cne '0.3.0'){throw 'Unexpected version.'}
    $archive = Get-Content -LiteralPath "docs/m2.2/$key.json" -Raw | ConvertFrom-Json -AsHashtable
    if ($archive.version -cne '0.2.2') {throw 'Unexpected viewer example version.'}
    $reference.version = $archive.version
    if (($reference | ConvertTo-Json -Depth 8 -Compress) -cne ($archive | ConvertTo-Json -Depth 8 -Compress)) {
      throw 'The archived M2.2 example changed.'
    }
    $reference.version = $actual.version
    if (($reference | ConvertTo-Json -Depth 8 -Compress) -cne ($actual | ConvertTo-Json -Depth 8 -Compress)) {
      throw "The $key report differs from the original synthetic result."
    }
    foreach($sample in @("docs/examples/$key.json","offline/$key.json")){
      if ((Get-FileHash -LiteralPath $path).Hash -cne (Get-FileHash -LiteralPath $sample).Hash) {
        throw 'Redacted example does not match the actual CLI output.'
      }
    }
  }
  Write-Output 'All four regenerated CLI reports matched the archived values. Each new example matched byte for byte.'
} finally { Pop-Location }

# Both mounts select five originals, including a binary and a flagged file.
$mounts = [Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
foreach ($report in Get-ChildItem -LiteralPath $results -Filter 'distribution.json' -Recurse -File) {
  $record = Get-Content -LiteralPath $report.FullName -Raw | ConvertFrom-Json
  if ($record.base -cnotin @('/','/projects/publicpeek/') -or !$mounts.Add($record.base)) {throw 'Unexpected static mount.'}
  if ($record.requests.Count -ne 3 -or $record.events.Count -or $record.workers -lt 4 -or $record.entries -ne 5) {throw 'Incomplete static review.'}
  $expected.Clear()
  foreach ($name in @('index.md','docs/東京.txt','src/empty.txt','.env.local','texture.bin')) {
    $expected.Add($name,[IO.File]::ReadAllBytes((Join-Path $report.DirectoryName "static-sample/$name")))
  }
  $first = Join-Path $report.DirectoryName 'static-before.zip'
  $second = Join-Path $report.DirectoryName 'static-after.zip'
  Assert-ReportArchive $first $expected
  Assert-ReportArchive $second $expected
  if (![Linq.Enumerable]::SequenceEqual[byte]([IO.File]::ReadAllBytes($first),[IO.File]::ReadAllBytes($second))) {throw 'Static ZIP bytes changed.'}
}
if ($mounts.Count -ne 2) {throw 'Run tests for both static paths.'}
Write-Output 'Both static mounts preserved all five names and payloads across report changes.'
