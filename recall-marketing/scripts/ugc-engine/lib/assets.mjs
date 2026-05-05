export function findAssetsForAngle(assets, { angleId, type }) {
  return assets.filter((asset) => {
    const angleMatches = asset.angles.includes(angleId);
    const typeMatches = type ? asset.type === type : true;
    return angleMatches && typeMatches;
  });
}

function scoreAsset(asset, proofFeatures) {
  const featureMatches = asset.features.filter((feature) =>
    proofFeatures.includes(feature),
  ).length;
  const qualityScore = {
    winner: 5,
    good: 4,
    usable: 3,
    candidate: 2,
    fixture: 1,
  }[asset.quality] ?? 0;
  const timingScore = asset.firstMeaningfulFrameMs <= 1000 ? 2 : 0;
  return featureMatches * 10 + qualityScore + timingScore;
}

export function pickAppProofAssets(assets, { angleId, proofFeatures, count }) {
  const matches = findAssetsForAngle(assets, {
    angleId,
    type: "screenRecording",
  })
    .filter((asset) =>
      asset.features.some((feature) => proofFeatures.includes(feature)),
    )
    .sort((a, b) => scoreAsset(b, proofFeatures) - scoreAsset(a, proofFeatures));

  if (matches.length < count) {
    throw new Error(
      `No matching app proof assets for ${angleId}; needed ${count}, found ${matches.length}`,
    );
  }

  return matches.slice(0, count);
}

export function findAssetById(assets, assetId) {
  const asset = assets.find((candidate) => candidate.id === assetId);
  if (!asset) {
    throw new Error(`No asset with id ${assetId}`);
  }
  return asset;
}
