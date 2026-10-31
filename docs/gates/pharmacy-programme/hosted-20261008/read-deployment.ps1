$ErrorActionPreference='Stop'
$ProgressPreference='SilentlyContinue'
$project='5d09f04e-3f47-410c-8ae9-e6af020f09db'
$environment='46ae13d3-c08d-4424-9cff-9be30bdd3a8c'
$service='ddee69d9-3734-4bd4-9cfb-9559d54f50ec'
$result=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');productionMutations=0;secretValuesPrinted=$false}
try {
 $raw=& railway status --json 2>$null
 if($LASTEXITCODE -ne 0){throw 'Status unavailable'}
 $status=($raw -join "`n")|ConvertFrom-Json;$raw=$null
 if($status.id -ne $project){throw 'Project mismatch'}
 $envNode=@($status.environments.edges.node|Where-Object{$_.id -eq $environment -and $_.name -eq 'production'})
 if($envNode.Count -ne 1){throw 'Environment mismatch'}
 $serviceNode=@($envNode[0].serviceInstances.edges.node|Where-Object{$_.serviceId -eq $service -and $_.serviceName -eq 'wacrm'})
 if($serviceNode.Count -ne 1){throw 'Service mismatch'}
 $instance=$serviceNode[0]
 $result.target=[ordered]@{projectId=$project;project=$status.name;environmentId=$environment;environment='production';serviceId=$service;service='wacrm';domains=$instance.domains;deploymentId=$instance.latestDeployment.id;deploymentStatus=$instance.latestDeployment.status;imageDigest=$instance.latestDeployment.meta.imageDigest;builder=$instance.latestDeployment.meta.serviceManifest.build.builder;healthcheckPath=$instance.latestDeployment.meta.serviceManifest.deploy.healthcheckPath;restartPolicy=$instance.latestDeployment.meta.serviceManifest.deploy.restartPolicyType}
 $raw=& railway variable list --project $project --environment $environment --service $service --json 2>$null
 if($LASTEXITCODE -ne 0){throw 'Variables unavailable'}
 $config=($raw -join "`n")|ConvertFrom-Json;$raw=$null
 if($config.NEXT_PUBLIC_SUPABASE_URL -ne 'https://tyaittqixrzufrqbppqb.supabase.co'){throw 'Supabase target mismatch'}
 $result.publicConfig=[ordered]@{supabaseUrl=$config.NEXT_PUBLIC_SUPABASE_URL;siteUrl=$config.NEXT_PUBLIC_SITE_URL;aiEnabled=($config.PHARMACY_AI_ENABLED -eq '1');syntheticFixtureFlag=($config.PHARMACY_LOCAL_E2E -eq '1')}
 $result.configuration=@{};foreach($name in @('NEXT_PUBLIC_SUPABASE_ANON_KEY','SUPABASE_SERVICE_ROLE_KEY','ENCRYPTION_KEY','META_APP_SECRET','REDIS_URL','PHARMACY_JOB_TOKEN','PHARMACY_JOB_ACTOR_ID','OPENAI_API_KEY','GOOGLE_API_KEY')){$result.configuration[$name]=[bool]$config.$name}
 $result.encryptionKeyShapeValid=([string]$config.ENCRYPTION_KEY -match '^[0-9a-fA-F]{64}$')
 $origin=@($instance.domains.serviceDomains|ForEach-Object{'https://'+$_.domain})|Select-Object -First 1
 if(!$origin){throw 'Production URL absent'}
 $result.productionUrl=$origin
 $result.http=@();foreach($path in @('/api/health','/api/pharmacy/readiness','/pharmacy','/pharmacy/partner','/pharmacy/admin','/whatsmedi')){
  try {$response=Invoke-WebRequest -Uri ($origin+$path) -UseBasicParsing -TimeoutSec 30;$entry=[ordered]@{path=$path;httpStatus=[int]$response.StatusCode};if($path -eq '/api/health'){$entry.body=$response.Content|ConvertFrom-Json};$result.http+=$entry}
  catch {$code=$null;try{$code=[int]$_.Exception.Response.StatusCode}catch{};$result.http+=@{path=$path;httpStatus=$code;errorType=$_.Exception.GetType().Name}}
 }
 $result.status='READ_ONLY_DEPLOYMENT_PREFLIGHT_CAPTURED'
} catch {$result.status='READ_ONLY_DEPLOYMENT_PREFLIGHT_FAILED';$result.errorType=$_.Exception.GetType().Name}
finally {$config=$null;$raw=$null;$status=$null;$response=$null}
$output=Join-Path $PSScriptRoot 'deployment-preflight.json'
$result|ConvertTo-Json -Depth 10|Set-Content -LiteralPath $output -Encoding utf8
$result|ConvertTo-Json -Depth 7
if($result.status -ne 'READ_ONLY_DEPLOYMENT_PREFLIGHT_CAPTURED'){exit 1}
