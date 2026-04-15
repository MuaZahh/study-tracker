import React from "react";
import { AbsoluteFill, Sequence } from "remotion";
import { PixelOverwhelm } from "./PixelOverwhelm";
import { RecallFixesThis } from "./RecallFixesThis";
import { HomeRevisionScene } from "./HomeRevisionScene";
import { ChaptersScene } from "./ChaptersScene";
import { StudyModesScene } from "./StudyModesScene";
import { AIInsightsScene } from "./AIInsightsScene";
import { SubjectsScene } from "./SubjectsScene";
import { CTAScene } from "./CTAScene";
import { AD } from "../utils/constants";

export const TikTokAd: React.FC = () => {
  return (
    <AbsoluteFill>
      <Sequence from={0} durationInFrames={AD.scene1End}>
        <PixelOverwhelm />
      </Sequence>
      <Sequence from={AD.scene2Start} durationInFrames={AD.scene2End - AD.scene2Start}>
        <RecallFixesThis />
      </Sequence>
      <Sequence from={AD.scene3Start} durationInFrames={AD.scene3End - AD.scene3Start}>
        <HomeRevisionScene />
      </Sequence>
      <Sequence from={AD.scene4Start} durationInFrames={AD.scene4End - AD.scene4Start}>
        <ChaptersScene />
      </Sequence>
      <Sequence from={AD.scene5Start} durationInFrames={AD.scene5End - AD.scene5Start}>
        <StudyModesScene />
      </Sequence>
      <Sequence from={AD.scene6Start} durationInFrames={AD.scene6End - AD.scene6Start}>
        <AIInsightsScene />
      </Sequence>
      <Sequence from={AD.scene7Start} durationInFrames={AD.scene7End - AD.scene7Start}>
        <SubjectsScene />
      </Sequence>
      <Sequence from={AD.scene8Start} durationInFrames={AD.scene8End - AD.scene8Start}>
        <CTAScene />
      </Sequence>
    </AbsoluteFill>
  );
};
