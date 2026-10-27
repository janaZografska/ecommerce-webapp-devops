param(
    [Parameter(Mandatory = $true)]
    [string]$Image,

    [switch]$CheckCluster,

    [switch]$Deploy,

    [string]$CommitSha
)

$ErrorActionPreference = "Stop"

# Deployment must always include Kubernetes safety checks
if ($Deploy -and -not $CheckCluster) {
    throw "Deployment requires -CheckCluster."
}

# Validate an optional Git commit identifier
if ($CommitSha -and $CommitSha -notmatch '^[0-9a-fA-F]{7,40}$') {
    throw "CommitSha must be a valid 7-40 character hexadecimal Git commit ID."
}

# Every new deployment must identify its source commit
if ($Deploy -and -not $CommitSha) {
    throw "Deployment requires -CommitSha for release tracking."
}

# Validate the image reference (tag-based images for now)
if ($Image -notmatch '^(?<name>[a-z0-9][a-z0-9._:/-]*):(?<tag>[A-Za-z0-9_][A-Za-z0-9_.-]{0,127})$') {
    throw "Invalid image reference. Provide an explicit image name and tag."
}

$imageName = $Matches['name']
$imageTag = $Matches['tag']

if ($imageTag -eq "latest") {
    throw "Do not use 'latest'. Provide a specific image version."
}

# Locate Kubernetes manifests relative to this script
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$k8sDir = Join-Path $repoRoot "k8s"

# Optional Kubernetes pre-deployment checks
if ($CheckCluster) {

    Write-Host "Checking Kubernetes environment..."

    # Verify Minikube is installed
    if (-not (Get-Command minikube -ErrorAction SilentlyContinue)) {
        throw "Minikube is not installed or is not available in PATH."
    }

    # Verify the active Kubernetes context
    $contextOutput = & minikube kubectl -- config current-context

    if ($LASTEXITCODE -ne 0) {
        throw "Failed to determine the Kubernetes context."
    }

    $context = ($contextOutput -join "`n").Trim()

    if ($context -ne "minikube") {
        throw "Unexpected Kubernetes context: $context. Expected: minikube."
    }

    # Verify the target Deployment exists
    $deploymentOutput = & minikube kubectl -- `
        --context=minikube `
        --namespace=default `
        get deployment product-service -o json

    if ($LASTEXITCODE -ne 0) {
        throw "Cannot access the product-service Deployment."
    }

    $deployment = ($deploymentOutput -join "`n") | ConvertFrom-Json

    # Locate the expected application container
    $container = $deployment.spec.template.spec.containers |
        Where-Object { $_.name -eq "product-service" } |
        Select-Object -First 1

    if ($null -eq $container) {
        throw "The Deployment does not contain the product-service container."
    }

    Write-Host "Kubernetes environment verified!"
    Write-Host "Context: $context"
    Write-Host "Namespace: default"
    Write-Host "Deployment: $($deployment.metadata.name)"
    Write-Host "Currently deployed image: $($container.image)"
}

# Create a temporary Kustomize overlay beside the base directory
$overlayDir = Join-Path $k8sDir (".phase7-" + [guid]::NewGuid().ToString("N"))

New-Item -ItemType Directory -Path $overlayDir | Out-Null

try {
    $kustomization = @"
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization

resources:
  - ../product-service

images:
  - name: ecommerce-product-service
    newName: $imageName
    newTag: $imageTag
"@

# Add release metadata when a Git commit is provided
if ($CommitSha) {

    $releasePatch = @"
apiVersion: apps/v1
kind: Deployment
metadata:
  name: product-service
  annotations:
    kubernetes.io/change-cause: "image=$Image commit=$CommitSha"
spec:
  template:
    metadata:
      annotations:
        devops.local/git-commit: "$CommitSha"
"@

    $releasePatch | Set-Content `
        -Path (Join-Path $overlayDir "release-metadata.yaml") `
        -Encoding utf8

    $kustomization += "`npatches:`n  - path: release-metadata.yaml`n"
}

    $kustomization | Set-Content `
        -Path (Join-Path $overlayDir "kustomization.yaml") `
        -Encoding utf8

    Write-Host "Rendering Kubernetes configuration..."

    $rendered = & minikube kubectl -- kustomize $overlayDir

    if ($LASTEXITCODE -ne 0) {
        throw "Kustomize rendering failed."
    }

    # Verify that the rendered manifest contains the requested image
    $renderedText = $rendered -join "`n"
    $expectedImage = '(?m)^\s*image:\s+' + [regex]::Escape($Image) + '\s*$'

    if ($renderedText -notmatch $expectedImage) {
        throw "Rendered configuration does not contain the expected image: $Image"
    }

    # Verify release metadata when a Git commit is provided
    if ($CommitSha) {

        $deploymentYaml = $renderedText -split '(?m)^---\s*$' |
            Where-Object { $_ -match '(?m)^kind:\s*Deployment\s*$' } |
            Select-Object -First 1

        if (-not $deploymentYaml) {
            throw "Rendered configuration does not contain a Deployment."
        }

        $commitPattern = '(?m)^\s*devops\.local/git-commit:\s*["'']?' +
            [regex]::Escape($CommitSha) + '["'']?\s*$'

        $changeCause = "image=$Image commit=$CommitSha"

        $causePattern = '(?m)^\s*kubernetes\.io/change-cause:\s*["'']?' +
            [regex]::Escape("image=$Image") +
            '\s+' +
            [regex]::Escape("commit=$CommitSha") +
            '["'']?\s*$'

        if ($deploymentYaml -notmatch $commitPattern) {
            throw "Rendered Deployment is missing the correct Git commit annotation."
        }

        if ($deploymentYaml -notmatch $causePattern) {
            throw "Rendered Deployment is missing the correct change-cause annotation."
        }

        Write-Host "Release metadata verified!"
        Write-Host "Git commit: $CommitSha"
        Write-Host "Change cause: $changeCause"
    }

   Write-Host "Rendering successful!"
   Write-Host "Selected image: $Image"

   if ($CheckCluster) {

       Write-Host "Validating manifest with Kubernetes (server-side dry run)..."

       $validationOutput = $renderedText |
           & minikube kubectl -- `
               --context=minikube `
               --namespace=default `
               apply --dry-run=server -f -

       if ($LASTEXITCODE -ne 0) {
           throw "Kubernetes manifest validation failed."
       }

       $validationOutput | ForEach-Object {
           Write-Host $_
       }

       Write-Host "Kubernetes validation successful!"
   }

   if ($Deploy) {

       Write-Host "Starting deployment..."
       Write-Host "Previous image: $($container.image)"
       Write-Host "Requested image: $Image"

       # Apply the validated Kubernetes configuration
       $applyOutput = $renderedText |
           & minikube kubectl -- `
               --context=minikube `
               --namespace=default `
               apply -f -

       if ($LASTEXITCODE -ne 0) {
           throw "Kubernetes deployment failed during apply."
       }

       $applyOutput | ForEach-Object {
           Write-Host $_
       }

       # Wait for the Deployment to become available
       Write-Host "Waiting for Product-service rollout..."

       & minikube kubectl -- `
           --context=minikube `
           --namespace=default `
           rollout status deployment/product-service --timeout=180s

       if ($LASTEXITCODE -ne 0) {
           throw "Product-service rollout failed or timed out."
       }

       # Read the live Deployment again
       $updatedOutput = & minikube kubectl -- `
           --context=minikube `
           --namespace=default `
           get deployment product-service -o json

       if ($LASTEXITCODE -ne 0) {
           throw "Could not verify the updated Deployment."
       }

       $updatedDeployment = ($updatedOutput -join "`n") | ConvertFrom-Json

       $updatedContainer = $updatedDeployment.spec.template.spec.containers |
           Where-Object { $_.name -eq "product-service" } |
           Select-Object -First 1

       if ($null -eq $updatedContainer -or $updatedContainer.image -ne $Image) {
           throw "Image verification failed. Expected: $Image"
       }

       if ($updatedDeployment.status.availableReplicas -lt 1) {
           throw "Product-service has no available replicas."
       }

       # Verify release metadata on the live Deployment
       if ($CommitSha) {

           $liveCommit = $updatedDeployment.spec.template.metadata.annotations.'devops.local/git-commit'

           $liveChangeCause = $updatedDeployment.metadata.annotations.'kubernetes.io/change-cause'

           $expectedChangeCause = "image=$Image commit=$CommitSha"

           if ($liveCommit -ne $CommitSha) {
               throw "Live Deployment Git commit does not match: $CommitSha"
           }

           if ($liveChangeCause -ne $expectedChangeCause) {
               throw "Live Deployment change-cause does not match the requested release."
           }

           Write-Host "Live release metadata verified!"
       }

       # Application-level HTTP smoke test
       Write-Host "Running Product-service HTTP smoke test..."

       $smokeOutput = & minikube kubectl -- `
           --context=minikube `
           --namespace=default `
           get --raw "/api/v1/namespaces/default/services/http:product-service:8082/proxy/api/products"

       if ($LASTEXITCODE -ne 0) {
           throw "HTTP smoke test failed: /api/products could not be reached."
       }

       $responseBody = ($smokeOutput -join "`n").Trim()

       # Verify that the endpoint returns valid JSON
       try {
           $null = ConvertFrom-Json -InputObject $responseBody -ErrorAction Stop
       }
       catch {
           throw "HTTP smoke test failed: The endpoint returned invalid JSON."
       }

       # Product-service should return a JSON array
       if (-not $responseBody.StartsWith("[")) {
           throw "HTTP smoke test failed: Expected a JSON array."
       }

       Write-Host "HTTP smoke test successful!"
       Write-Host "Product-service returned a valid JSON array."

       $revision = $updatedDeployment.metadata.annotations.'deployment.kubernetes.io/revision'

       Write-Host "Deployment verification successful!"
       Write-Host "Running image: $($updatedContainer.image)"
       Write-Host "Available replicas: $($updatedDeployment.status.availableReplicas)"
       Write-Host "Deployment revision: $revision"

       if ($CommitSha) {
           Write-Host "Git commit: $CommitSha"
       }
   }
   else {
       Write-Host "No Kubernetes resources were modified."
   }
}
catch {
    Write-Host ""
    Write-Host "Deployment script failed: $($_.Exception.Message)" -ForegroundColor Red

    if ($Deploy -and (Get-Command minikube -ErrorAction SilentlyContinue)) {

        Write-Host ""
        Write-Host "Collecting Kubernetes diagnostics..."

        try {
            Write-Host "`n--- Deployment status ---"

            & minikube kubectl -- `
                --context=minikube `
                --namespace=default `
                get deployment product-service -o wide

            Write-Host "`n--- Product-service Pods ---"

            & minikube kubectl -- `
                --context=minikube `
                --namespace=default `
                get pods -l app=product-service -o wide

            Write-Host "`n--- Recent Kubernetes events ---"

            & minikube kubectl -- `
                --context=minikube `
                --namespace=default `
                get events --sort-by=.metadata.creationTimestamp |
                Select-Object -Last 15
        }
        catch {
            Write-Warning "Could not collect all Kubernetes diagnostics."
        }
    }

    throw
}
finally {
    Remove-Item -Path $overlayDir -Recurse -Force
}