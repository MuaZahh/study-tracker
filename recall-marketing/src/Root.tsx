import { Composition } from "remotion";
import { RecallAd } from "./Composition";
import { ChaosMontage } from "./scenes/ChaosMontage";
import { HeroLanding } from "./scenes/HeroLanding";
import { QuickBrand } from "./scenes/QuickBrand";
import { NotificationDemo } from "./scenes/NotificationDemo";
import { TikTokAd } from "./scenes/TikTokAd";
import { PixelOverwhelm } from "./scenes/PixelOverwhelm";
import { RecallFixesThis } from "./scenes/RecallFixesThis";
import { HomeRevisionScene } from "./scenes/HomeRevisionScene";
import { ChaptersScene } from "./scenes/ChaptersScene";
import { StudyModesScene } from "./scenes/StudyModesScene";
import { AIInsightsScene } from "./scenes/AIInsightsScene";
import { SubjectsScene } from "./scenes/SubjectsScene";
import { CTAScene } from "./scenes/CTAScene";
import {
  VIDEO_WIDTH,
  VIDEO_HEIGHT,
  VIDEO_FPS,
  SCENE,
  AD,
} from "./utils/constants";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      {/* ═══ TikTok Ad (full 25s) ═══ */}
      <Composition
        id="TikTokAd"
        component={TikTokAd}
        durationInFrames={AD.totalFrames}
        fps={AD.fps}
        width={AD.width}
        height={AD.height}
      />

      {/* ═══ Individual ad scenes for preview ═══ */}
      <Composition
        id="Ad-PixelOverwhelm"
        component={PixelOverwhelm}
        durationInFrames={AD.scene1End}
        fps={AD.fps}
        width={AD.width}
        height={AD.height}
      />
      <Composition
        id="Ad-RecallFixesThis"
        component={RecallFixesThis}
        durationInFrames={AD.scene2End - AD.scene2Start}
        fps={AD.fps}
        width={AD.width}
        height={AD.height}
      />
      <Composition
        id="Ad-HomeRevision"
        component={HomeRevisionScene}
        durationInFrames={AD.scene3End - AD.scene3Start}
        fps={AD.fps}
        width={AD.width}
        height={AD.height}
      />
      <Composition
        id="Ad-Chapters"
        component={ChaptersScene}
        durationInFrames={AD.scene4End - AD.scene4Start}
        fps={AD.fps}
        width={AD.width}
        height={AD.height}
      />
      <Composition
        id="Ad-StudyModes"
        component={StudyModesScene}
        durationInFrames={AD.scene5End - AD.scene5Start}
        fps={AD.fps}
        width={AD.width}
        height={AD.height}
      />
      <Composition
        id="Ad-AIInsights"
        component={AIInsightsScene}
        durationInFrames={AD.scene6End - AD.scene6Start}
        fps={AD.fps}
        width={AD.width}
        height={AD.height}
      />
      <Composition
        id="Ad-Subjects"
        component={SubjectsScene}
        durationInFrames={AD.scene7End - AD.scene7Start}
        fps={AD.fps}
        width={AD.width}
        height={AD.height}
      />
      <Composition
        id="Ad-CTA"
        component={CTAScene}
        durationInFrames={AD.scene8End - AD.scene8Start}
        fps={AD.fps}
        width={AD.width}
        height={AD.height}
      />

      {/* 5-second brand reveal */}
      <Composition
        id="QuickBrand"
        component={QuickBrand}
        durationInFrames={150}
        fps={VIDEO_FPS}
        width={VIDEO_WIDTH}
        height={VIDEO_HEIGHT}
      />

      {/* Notification flood demo — Pixel 7 Pro native res (3.5s + 0.5s black) */}
      <Composition
        id="NotificationDemo"
        component={NotificationDemo}
        durationInFrames={120}
        fps={VIDEO_FPS}
        width={1080}
        height={2400}
      />

      {/* Full superhero sequence (7s) */}
      <Composition
        id="RecallAd"
        component={RecallAd}
        durationInFrames={SCENE.totalFrames}
        fps={VIDEO_FPS}
        width={VIDEO_WIDTH}
        height={VIDEO_HEIGHT}
      />

      {/* Individual scenes for previewing independently */}
      <Composition
        id="ChaosMontage"
        component={ChaosMontage}
        durationInFrames={SCENE.totalFrames}
        fps={VIDEO_FPS}
        width={VIDEO_WIDTH}
        height={VIDEO_HEIGHT}
      />
      <Composition
        id="HeroLanding"
        component={HeroLanding}
        durationInFrames={SCENE.totalFrames}
        fps={VIDEO_FPS}
        width={VIDEO_WIDTH}
        height={VIDEO_HEIGHT}
      />
    </>
  );
};
