param(
  [string]$Destination = "D:\Project\react_retro_crt",
  [switch]$DryRun
)

$ErrorActionPreference = "Stop"

$Source = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$DestFull = [System.IO.Path]::GetFullPath($Destination)
$ManifestName = ".react-retro-crt-export-manifest.json"
$ManifestPath = Join-Path $DestFull $ManifestName
$ExpectedOrigin = "https://github.com/kotiti/react_retro_crt.git"

function To-Rel([string]$Path, [string]$Root) {
  $rootFull = [System.IO.Path]::GetFullPath($Root).TrimEnd([System.IO.Path]::DirectorySeparatorChar, [System.IO.Path]::AltDirectorySeparatorChar) + [System.IO.Path]::DirectorySeparatorChar
  $pathFull = [System.IO.Path]::GetFullPath($Path)
  $rootUri = [System.Uri]::new($rootFull)
  $pathUri = [System.Uri]::new($pathFull)
  return ([System.Uri]::UnescapeDataString($rootUri.MakeRelativeUri($pathUri).ToString()) -replace "\\", "/")
}

function Guard-Destination {
  if ($DestFull -eq $Source -or $DestFull.StartsWith($Source + [System.IO.Path]::DirectorySeparatorChar)) {
    throw "Refusing to export into the private source repo or a child of it: $DestFull"
  }
  if (!(Test-Path $DestFull)) {
    if ($DryRun) {
      Write-Host "[dry-run] would create destination $DestFull"
      return
    }
    New-Item -ItemType Directory -Force -Path $DestFull | Out-Null
    git -C $DestFull init | Out-Null
    git -C $DestFull remote add origin $ExpectedOrigin | Out-Null
  } elseif (!(Test-Path (Join-Path $DestFull ".git"))) {
    throw "Destination exists but is not a git repo: $DestFull"
  }

  if ((Test-Path (Join-Path $DestFull ".git")) -and !$DryRun) {
    $origin = ""
    try { $origin = (git -C $DestFull remote get-url origin 2>$null).Trim() } catch {}
    if ([string]::IsNullOrWhiteSpace($origin)) {
      git -C $DestFull remote add origin $ExpectedOrigin | Out-Null
      $origin = $ExpectedOrigin
    }
    if ($origin -ne $ExpectedOrigin -and $origin -ne "git@github.com:kotiti/react_retro_crt.git") {
      throw "Destination origin mismatch. Expected $ExpectedOrigin, got $origin"
    }
  }
}

function Assert-PublicPath([string]$Rel) {
  $deny = @(
    "node_modules/", "dist/", ".agents/", ".claude/", ".codex/", ".Codex/", ".omx/",
    "brain/", "CLI-RPG/", ".code-review-graph/", ".env", ".env.", "*.local."
  )
  foreach ($prefix in $deny) {
    if ($prefix.EndsWith("/")) {
      if ($Rel.StartsWith($prefix)) { throw "Denied path selected for export: $Rel" }
    } elseif ($Rel -like $prefix) {
      throw "Denied path selected for export: $Rel"
    }
  }
}

function Copy-FileTracked([string]$Rel, [System.Collections.Generic.List[string]]$Manifest) {
  Assert-PublicPath $Rel
  $srcFile = Join-Path $Source $Rel
  $dstFile = Join-Path $DestFull $Rel
  $Manifest.Add(($Rel -replace "\\", "/"))
  if ($DryRun) {
    Write-Host "[dry-run] copy $Rel"
    return
  }
  New-Item -ItemType Directory -Force -Path (Split-Path $dstFile -Parent) | Out-Null
  Copy-Item -LiteralPath $srcFile -Destination $dstFile -Force
}

function Copy-DirTracked([string]$RelDir, [System.Collections.Generic.List[string]]$Manifest) {
  $srcDir = Join-Path $Source $RelDir
  if (!(Test-Path $srcDir)) { throw "Missing required export directory: $RelDir" }
  Get-ChildItem -LiteralPath $srcDir -Recurse -File | ForEach-Object {
    $rel = To-Rel $_.FullName $Source
    Assert-PublicPath $rel
    Copy-FileTracked $rel $Manifest
  }
}

function Write-PublicGitignore([System.Collections.Generic.List[string]]$Manifest) {
  $rel = ".gitignore"
  $Manifest.Add($rel)
  if ($DryRun) {
    Write-Host "[dry-run] write generated .gitignore"
    return
  }
  @"
node_modules/
dist/
test-artifacts/
.env
.env.*
*.local.*
*.log
.DS_Store
Thumbs.db
.omx/
brain/
.agents/
.claude/
.codex/
.Codex/
.code-review-graph/
"@ | Set-Content -Encoding UTF8 -Path (Join-Path $DestFull $rel)
}

function Remove-OldManifestFiles([System.Collections.Generic.List[string]]$NextManifest) {
  if (!(Test-Path $ManifestPath)) { return }
  $old = Get-Content -Raw -Path $ManifestPath | ConvertFrom-Json
  $next = @{}
  $NextManifest | ForEach-Object { $next[$_] = $true }
  foreach ($rel in $old.files) {
    if ($rel -eq $ManifestName -or $rel -eq ".gitignore") { continue }
    if (!$next.ContainsKey($rel)) {
      $target = Join-Path $DestFull $rel
      if ((Test-Path $target) -and -not $DryRun) {
        Remove-Item -LiteralPath $target -Force
      } elseif ($DryRun) {
        Write-Host "[dry-run] remove old exported file $rel"
      }
    }
  }
}

function Assert-NoDeniedOutput {
  if (!(Test-Path $DestFull)) { return }
  $denied = @(".agents", ".claude", ".codex", ".Codex", ".omx", "brain", "CLI-RPG", ".code-review-graph")
  $found = @()
  foreach ($name in $denied) {
    $candidate = Join-Path $DestFull $name
    if (Test-Path $candidate) { $found += $name }
  }
  if ($found.Count -gt 0) {
    throw "Denied paths exist in public destination: $($found -join ', ')"
  }
}

Guard-Destination
$manifest = [System.Collections.Generic.List[string]]::new()

Copy-DirTracked "src" $manifest
Copy-DirTracked "public" $manifest
Copy-DirTracked ".crt" $manifest
Copy-DirTracked "tests/e2e" $manifest

@(
  "README.md",
  "DESIGN.md",
  "package.json",
  "package-lock.json",
  "vite.config.js",
  "index.html",
  "scripts/export-public.ps1",
  "scripts/repair-crt-diagnostics.mjs",
  "scripts/verify-retro-crt.mjs",
  "scripts/verify-crt-profile.mjs",
  "scripts/verify-architecture-boundaries.mjs",
  "scripts/verify-public-export.mjs",
  "scripts/verify-framework.mjs",
  "scripts/verify-crt-compiler.mjs",
  "scripts/verify-react-dom-crt-transform.mjs"
) | ForEach-Object {
  if (Test-Path (Join-Path $Source $_)) { Copy-FileTracked $_ $manifest }
}

Write-PublicGitignore $manifest
Remove-OldManifestFiles $manifest

$manifest.Add($ManifestName)
if (!$DryRun) {
  [ordered]@{
    source = "CLI_UX private export"
    expectedOrigin = $ExpectedOrigin
    generatedAt = (Get-Date).ToUniversalTime().ToString("o")
    files = @($manifest | Sort-Object -Unique)
  } | ConvertTo-Json -Depth 5 | Set-Content -Encoding UTF8 -Path $ManifestPath
}

Assert-NoDeniedOutput

Write-Host "Export complete: $DestFull"
Write-Host "Denied-path audit: pass"
if (Test-Path (Join-Path $DestFull ".git")) {
  git -C $DestFull status --short
}
