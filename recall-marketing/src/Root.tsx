import React from "react";
import {
	AbsoluteFill,
	Composition,
	Img,
	Sequence,
	interpolate,
	spring,
	staticFile,
	useCurrentFrame,
} from "remotion";

const FPS = 30;
const DURATION = 20 * FPS;

const colors = {
	bg: "#0B0E14",
	card: "#151A23",
	card2: "#1D2430",
	text: "#FFFFFF",
	muted: "#A8B5C7",
	border: "#334155",
	green: "#10B981",
	red: "#EF4444",
	orange: "#F59E0B",
	purple: "#8B5CF6",
	blue: "#60A5FA",
};

const ease = (frame: number, start: number, end: number, from = 0, to = 1) =>
	interpolate(frame, [start, end], [from, to], {
		extrapolateLeft: "clamp",
		extrapolateRight: "clamp",
	});

const pop = (frame: number, start: number, mass = 0.8) =>
	spring({
		frame: frame - start,
		fps: FPS,
		config: { damping: 13, stiffness: 145, mass },
	});

const fadeRange = (frame: number, start: number, end: number) => {
	const intro = ease(frame, start, start + 8);
	const outro = ease(frame, end - 8, end, 1, 0);
	return Math.min(intro, outro);
};

type ScreenName =
	| "home"
	| "chaos"
	| "revisions"
	| "subjects"
	| "flashcards"
	| "study"
	| "papers"
	| "insights"
	| "final";

const getScreen = (frame: number): ScreenName => {
	if (frame < 45) return "home";
	if (frame < 105) return "chaos";
	if (frame < 165) return "home";
	if (frame < 240) return "revisions";
	if (frame < 300) return "subjects";
	if (frame < 390) return "flashcards";
	if (frame < 465) return "study";
	if (frame < 525) return "papers";
	if (frame < 570) return "insights";
	return "final";
};

const Caption: React.FC<{
	children: React.ReactNode;
	start: number;
	end: number;
	size?: number;
	top?: number;
	accent?: string;
}> = ({ children, start, end, size = 72, top = 112, accent = colors.text }) => {
	const frame = useCurrentFrame();
	const opacity = fadeRange(frame, start, end);
	const y = interpolate(opacity, [0, 1], [34, 0]);
	const scale = interpolate(opacity, [0, 1], [0.96, 1]);

	return (
		<div
			style={{
				position: "absolute",
				top,
				left: 58,
				right: 58,
				opacity,
				transform: `translateY(${y}px) scale(${scale})`,
				color: accent,
				fontFamily:
					"Outfit, Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, sans-serif",
				fontSize: size,
				fontWeight: 850,
				lineHeight: 0.94,
				letterSpacing: 0,
				textAlign: "center",
				textWrap: "balance",
				textShadow: "0 18px 48px rgba(0,0,0,0.55)",
				zIndex: 20,
			}}
		>
			{children}
		</div>
	);
};

const Pill: React.FC<{
	label: string;
	tone?: "green" | "orange" | "red" | "blue" | "default";
	style?: React.CSSProperties;
}> = ({ label, tone = "default", style }) => {
	const toneColor =
		tone === "green"
			? colors.green
			: tone === "orange"
				? colors.orange
				: tone === "red"
					? colors.red
					: tone === "blue"
						? colors.blue
						: colors.muted;

	return (
		<div
			style={{
				padding: "9px 13px",
				borderRadius: 999,
				background: `${toneColor}22`,
				color: toneColor,
				fontSize: 18,
				fontWeight: 800,
				whiteSpace: "nowrap",
				...style,
			}}
		>
			{label}
		</div>
	);
};

const MiniCard: React.FC<{
	children: React.ReactNode;
	style?: React.CSSProperties;
	delay?: number;
}> = ({ children, style, delay = 0 }) => {
	const frame = useCurrentFrame();
	const s = pop(frame, delay);
	const opacity = ease(frame, delay, delay + 8);

	return (
		<div
			style={{
				background: colors.card,
				border: `1px solid ${colors.border}`,
				borderRadius: 18,
				padding: 20,
				boxShadow: "0 22px 70px rgba(0,0,0,0.34)",
				opacity,
				transform: `scale(${0.9 + s * 0.1}) translateY(${(1 - s) * 22}px)`,
				...style,
			}}
		>
			{children}
		</div>
	);
};

const PhoneFrame: React.FC<{ screen: ScreenName }> = ({ screen }) => {
	const frame = useCurrentFrame();
	const phoneIn = pop(frame, 22);
	const tilt = interpolate(frame, [0, 180, 360, 600], [-2, 1.2, -1.2, 0]);
	const y = interpolate(phoneIn, [0, 1], [110, 0]);

	return (
		<div
			style={{
				position: "absolute",
				left: "50%",
				top: 408,
				width: 428,
				height: 928,
				transform: `translateX(-50%) translateY(${y}px) rotate(${tilt}deg) scale(${0.86 + phoneIn * 0.14})`,
				borderRadius: 54,
				background: "#05070A",
				padding: 12,
				boxShadow:
					"0 44px 110px rgba(0,0,0,0.62), inset 0 0 0 2px rgba(255,255,255,0.08)",
				zIndex: 7,
			}}
		>
			<div
				style={{
					position: "absolute",
					top: 16,
					left: "50%",
					width: 116,
					height: 28,
					transform: "translateX(-50%)",
					background: "#05070A",
					borderRadius: 999,
					zIndex: 4,
				}}
			/>
			<div
				style={{
					position: "relative",
					overflow: "hidden",
					width: "100%",
					height: "100%",
					borderRadius: 44,
					background: colors.bg,
					color: colors.text,
					fontFamily:
						"Outfit, Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, sans-serif",
				}}
			>
				<AnimatedScreen screen={screen} />
			</div>
		</div>
	);
};

const ScreenHeader: React.FC<{ title: string; sub?: string }> = ({ title, sub }) => (
	<div style={{ padding: "48px 26px 16px" }}>
		<div style={{ color: colors.text, fontSize: 31, fontWeight: 850 }}>{title}</div>
		{sub ? (
			<div style={{ color: colors.muted, fontSize: 17, marginTop: 6, fontWeight: 650 }}>{sub}</div>
		) : null}
	</div>
);

const ProgressBar: React.FC<{ progress: number; color?: string }> = ({
	progress,
	color = colors.green,
}) => (
	<div
		style={{
			height: 10,
			background: colors.card2,
			borderRadius: 999,
			overflow: "hidden",
			marginTop: 14,
		}}
	>
		<div
			style={{
				height: "100%",
				width: `${progress * 100}%`,
				background: color,
				borderRadius: 999,
			}}
		/>
	</div>
);

const AppHome = () => {
	const frame = useCurrentFrame();
	const completed = frame > 218 ? 2 : frame > 205 ? 1 : 0;

	return (
		<>
			<ScreenHeader title="Still up at night?" />
			<div style={{ padding: "0 24px" }}>
				<div style={{ display: "flex", gap: 10, marginBottom: 18 }}>
					{["Mon", "Tue", "Wed", "Thu", "Fri"].map((day, i) => (
						<div
							key={day}
							style={{
								flex: 1,
								height: 54,
								borderRadius: 16,
								background: i === 2 ? colors.text : colors.card,
								color: i === 2 ? colors.bg : colors.muted,
								display: "grid",
								placeItems: "center",
								fontSize: 15,
								fontWeight: 850,
							}}
						>
							{day}
						</div>
					))}
				</div>

				<MiniCard delay={70} style={{ marginBottom: 18, padding: 22 }}>
					<div style={{ color: colors.muted, fontSize: 18, fontWeight: 750 }}>Today&apos;s focus</div>
					<div style={{ display: "flex", alignItems: "end", gap: 10, marginTop: 10 }}>
						<div style={{ fontSize: 52, lineHeight: 1, fontWeight: 900 }}>{completed}/3</div>
						<div style={{ color: colors.muted, fontSize: 18, paddingBottom: 6 }}>revisions done</div>
					</div>
					<ProgressBar progress={completed / 3 || 0.12} />
				</MiniCard>

				<RevisionRows />
			</div>
		</>
	);
};

const RevisionRows = () => {
	const frame = useCurrentFrame();
	const rows = [
		{ subject: "Chemistry", topic: "Ionic Bonding", tone: "orange" as const },
		{ subject: "Biology", topic: "Cell Division", tone: "green" as const },
		{ subject: "Maths", topic: "Quadratics", tone: "blue" as const },
	];

	return (
		<MiniCard delay={96}>
			<div style={{ display: "flex", justifyContent: "space-between", marginBottom: 18 }}>
				<div style={{ fontSize: 21, fontWeight: 850 }}>Today&apos;s revisions</div>
				<Pill label="Streak 7" tone="orange" />
			</div>
			{rows.map((row, i) => {
				const checked = frame > 204 + i * 14;
				return (
					<div
						key={row.topic}
						style={{
							display: "flex",
							alignItems: "center",
							gap: 14,
							padding: "14px 0",
							borderTop: i === 0 ? "none" : `1px solid ${colors.border}`,
						}}
					>
						<div
							style={{
								width: 32,
								height: 32,
								borderRadius: 10,
								background: checked ? colors.green : colors.card2,
								color: checked ? colors.text : colors.muted,
								display: "grid",
								placeItems: "center",
								fontWeight: 900,
								fontSize: 18,
							}}
						>
							{checked ? "✓" : ""}
						</div>
						<div style={{ flex: 1 }}>
							<div style={{ fontSize: 18, fontWeight: 850 }}>{row.topic}</div>
							<div style={{ color: colors.muted, fontSize: 14, marginTop: 3 }}>{row.subject}</div>
						</div>
						<Pill label="Due" tone={row.tone} />
					</div>
				);
			})}
		</MiniCard>
	);
};

const ChaosScreen = () => (
	<div style={{ padding: "76px 26px" }}>
		{[
			"What topic next?",
			"Past papers?",
			"Make flashcards?",
			"Forgot Biology",
			"Exam in 12 days",
		].map((label, i) => (
			<MiniCard
				key={label}
				delay={45 + i * 7}
				style={{
					position: "absolute",
					left: [30, 122, 56, 154, 38][i],
					top: [112, 230, 364, 494, 628][i],
					width: [250, 230, 288, 230, 260][i],
					transform: `rotate(${[-8, 7, -4, 9, -6][i]}deg)`,
				}}
			>
				<div style={{ fontSize: 21, fontWeight: 850 }}>{label}</div>
				<div style={{ color: colors.muted, marginTop: 8, fontSize: 15 }}>still not done</div>
			</MiniCard>
		))}
	</div>
);

const SubjectsScreen = () => (
	<>
		<ScreenHeader title="Subjects" sub="Progress that is easy to scan" />
		<div style={{ padding: "0 24px", display: "grid", gap: 16 }}>
			{[
				["Biology", "8/12 chapters", colors.green, 0.67],
				["Chemistry", "5/11 chapters", colors.orange, 0.45],
				["Maths", "10/14 chapters", colors.blue, 0.72],
			].map(([name, meta, color, progress], i) => (
				<MiniCard delay={248 + i * 8} key={name as string}>
					<div style={{ display: "flex", alignItems: "center", gap: 16 }}>
						<div
							style={{
								width: 58,
								height: 58,
								borderRadius: 19,
								background: `${color}22`,
								color: color as string,
								display: "grid",
								placeItems: "center",
								fontSize: 24,
								fontWeight: 900,
							}}
						>
							{String(name).slice(0, 1)}
						</div>
						<div style={{ flex: 1 }}>
							<div style={{ fontSize: 23, fontWeight: 900 }}>{name}</div>
							<div style={{ color: colors.muted, fontSize: 16, marginTop: 4 }}>{meta}</div>
							<ProgressBar progress={Number(progress)} color={color as string} />
						</div>
					</div>
				</MiniCard>
			))}
		</div>
	</>
);

const FlashcardsScreen = () => {
	const frame = useCurrentFrame();
	const generated = Math.floor(ease(frame, 318, 354, 0, 12));
	return (
		<>
			<ScreenHeader title="AI flashcards" sub="Paste notes. Get cards." />
			<div style={{ padding: "0 24px" }}>
				<MiniCard delay={306} style={{ height: 184 }}>
					<div style={{ color: colors.muted, fontSize: 16, fontWeight: 750 }}>Chemistry notes</div>
					<div style={{ marginTop: 14, color: colors.text, fontSize: 21, lineHeight: 1.25, fontWeight: 750 }}>
						Ionic bonding happens when electrons transfer...
					</div>
					<div
						style={{
							position: "absolute",
							right: 22,
							bottom: 18,
							background: colors.text,
							color: colors.bg,
							borderRadius: 999,
							padding: "12px 18px",
							fontSize: 16,
							fontWeight: 900,
						}}
					>
						Generate
					</div>
				</MiniCard>
				<div style={{ height: 22 }} />
				<div style={{ position: "relative", height: 330 }}>
					{[0, 1, 2].map((i) => {
						const p = pop(frame, 336 + i * 9);
						return (
							<div
								key={i}
								style={{
									position: "absolute",
									left: 24 + i * 18,
									top: 38 + i * 28,
									width: 306,
									height: 184,
									borderRadius: 22,
									background: i === 0 ? colors.text : colors.card,
									border: `1px solid ${colors.border}`,
									color: i === 0 ? colors.bg : colors.text,
									boxShadow: "0 28px 70px rgba(0,0,0,0.35)",
									padding: 24,
									transform: `rotate(${-8 + i * 6}deg) scale(${0.8 + p * 0.2})`,
								}}
							>
								<div style={{ fontSize: 18, opacity: 0.72, fontWeight: 850 }}>Card {i + 1}</div>
								<div style={{ fontSize: 26, lineHeight: 1.06, marginTop: 18, fontWeight: 900 }}>
									What is ionic bonding?
								</div>
							</div>
						);
					})}
				</div>
				<Pill label={`Generated ${generated} flashcards`} tone="green" style={{ width: "fit-content" }} />
			</div>
		</>
	);
};

const StudyModesScreen = () => {
	const frame = useCurrentFrame();
	const timer = (8.7 - ease(frame, 422, 456, 0, 4.2)).toFixed(1);
	return (
		<>
			<ScreenHeader title="Study Modes" sub="Practise until it sticks" />
			<div style={{ padding: "0 24px", display: "grid", gap: 16 }}>
				<MiniCard delay={394}>
					<div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
						<div>
							<div style={{ fontSize: 24, fontWeight: 900 }}>Flashcards</div>
							<div style={{ color: colors.muted, marginTop: 5 }}>Swipe: know it / still learning</div>
						</div>
						<Pill label="24 cards" />
					</div>
				</MiniCard>
				<MiniCard delay={410}>
					<div style={{ fontSize: 24, fontWeight: 900, marginBottom: 16 }}>Learn</div>
					{["A. Electron transfer", "B. Shared pair", "C. Nuclear decay"].map((answer, i) => (
						<div
							key={answer}
							style={{
								padding: "13px 15px",
								borderRadius: 14,
								marginTop: 9,
								background: i === 0 && frame > 430 ? colors.green : colors.card2,
								color: i === 0 && frame > 430 ? colors.text : colors.muted,
								fontWeight: 800,
								fontSize: 17,
							}}
						>
							{answer}
						</div>
					))}
				</MiniCard>
				<MiniCard delay={426}>
					<div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
						<div>
							<div style={{ fontSize: 24, fontWeight: 900 }}>Match</div>
							<div style={{ color: colors.muted, marginTop: 5 }}>Beat your best time</div>
						</div>
						<div style={{ fontSize: 42, fontWeight: 950, color: colors.orange }}>{timer}s</div>
					</div>
				</MiniCard>
			</div>
		</>
	);
};

const PapersScreen = () => (
	<>
		<ScreenHeader title="Past Papers" sub="Mistakes become a revision list" />
		<div style={{ padding: "0 24px" }}>
			<MiniCard delay={472}>
				<div style={{ display: "flex", justifyContent: "space-between" }}>
					<div>
						<div style={{ fontSize: 24, fontWeight: 900 }}>Paper 2</div>
						<div style={{ color: colors.muted, marginTop: 5 }}>May/June 2025</div>
					</div>
					<div style={{ fontSize: 52, color: colors.orange, fontWeight: 950 }}>68%</div>
				</div>
			</MiniCard>
			<div style={{ height: 18 }} />
			<MiniCard delay={492}>
				<div style={{ color: colors.muted, fontSize: 16, fontWeight: 750, marginBottom: 14 }}>
					Difficult chapters
				</div>
				<div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
					<Pill label="Ionic Bonding" tone="orange" />
					<Pill label="Cell Division" tone="red" />
					<Pill label="Quadratics" tone="blue" />
				</div>
			</MiniCard>
		</div>
	</>
);

const InsightsScreen = () => (
	<>
		<ScreenHeader title="AI Insights" sub="Know what needs work" />
		<div style={{ padding: "0 24px" }}>
			<MiniCard delay={526}>
				<div style={{ color: colors.orange, fontSize: 16, fontWeight: 900 }}>High priority</div>
				<div style={{ fontSize: 29, lineHeight: 1.08, fontWeight: 950, marginTop: 12 }}>
					Focus on Chemistry: Ionic Bonding next
				</div>
				<div style={{ color: colors.muted, fontSize: 17, lineHeight: 1.3, marginTop: 14 }}>
					Your flashcards and paper scores both point here.
				</div>
			</MiniCard>
			<div style={{ height: 18 }} />
			<MiniCard delay={542}>
				<div style={{ display: "flex", justifyContent: "space-between", marginBottom: 14 }}>
					<div style={{ color: colors.muted, fontWeight: 800 }}>Exam readiness</div>
					<div style={{ fontWeight: 900 }}>61%</div>
				</div>
				<ProgressBar progress={0.61} color={colors.green} />
			</MiniCard>
		</div>
	</>
);

const FinalScreen = () => (
	<div
		style={{
			height: "100%",
			display: "grid",
			placeItems: "center",
			padding: 42,
			textAlign: "center",
		}}
	>
		<Img
			src={staticFile("assets/recall-light.png")}
			style={{ width: 112, height: 112, borderRadius: 28, marginBottom: 24 }}
		/>
		<div style={{ fontSize: 50, fontWeight: 950, lineHeight: 0.95 }}>Recall</div>
		<div style={{ color: colors.muted, fontSize: 22, fontWeight: 750, marginTop: 14 }}>
			Stop guessing what to revise.
		</div>
	</div>
);

const AnimatedScreen: React.FC<{ screen: ScreenName }> = ({ screen }) => {
	return (
		<div style={{ position: "absolute", inset: 0 }}>
			<div
				style={{
					position: "absolute",
					inset: 0,
					background:
						"radial-gradient(circle at 40% 0%, rgba(255,255,255,0.08), transparent 34%), #0B0E14",
				}}
			/>
			<div style={{ position: "relative", zIndex: 2, height: "100%" }}>
				{screen === "chaos" ? <ChaosScreen /> : null}
				{screen === "home" || screen === "revisions" ? <AppHome /> : null}
				{screen === "subjects" ? <SubjectsScreen /> : null}
				{screen === "flashcards" ? <FlashcardsScreen /> : null}
				{screen === "study" ? <StudyModesScreen /> : null}
				{screen === "papers" ? <PapersScreen /> : null}
				{screen === "insights" ? <InsightsScreen /> : null}
				{screen === "final" ? <FinalScreen /> : null}
			</div>
			<div
				style={{
					position: "absolute",
					bottom: 20,
					left: "50%",
					width: 132,
					height: 5,
					transform: "translateX(-50%)",
					background: "rgba(255,255,255,0.55)",
					borderRadius: 999,
					zIndex: 6,
				}}
			/>
		</div>
	);
};

const PopOutLayer = () => {
	const frame = useCurrentFrame();
	const revisionPop = pop(frame, 190);
	const cardPop = pop(frame, 340);
	const insightPop = pop(frame, 530);

	return (
		<>
			<div
				style={{
					position: "absolute",
					left: 74,
					top: 878,
					width: 330,
					opacity: ease(frame, 188, 198) * ease(frame, 252, 262, 1, 0),
					transform: `rotate(-8deg) scale(${0.6 + revisionPop * 0.4}) translateY(${(1 - revisionPop) * 80}px)`,
					zIndex: 12,
				}}
			>
				<MiniCard delay={188}>
					<div style={{ fontSize: 26, fontWeight: 950 }}>Today&apos;s revision</div>
					<div style={{ color: colors.orange, fontSize: 22, fontWeight: 900, marginTop: 10 }}>
						Ionic Bonding
					</div>
				</MiniCard>
			</div>
			<div
				style={{
					position: "absolute",
					right: 82,
					top: 742,
					width: 300,
					height: 188,
					borderRadius: 24,
					background: colors.text,
					color: colors.bg,
					padding: 26,
					boxShadow: "0 40px 90px rgba(0,0,0,0.48)",
					opacity: ease(frame, 338, 350) * ease(frame, 390, 402, 1, 0),
					transform: `rotate(9deg) scale(${0.65 + cardPop * 0.35})`,
					zIndex: 13,
					fontFamily: "Outfit, Inter, ui-sans-serif, system-ui, sans-serif",
				}}
			>
				<div style={{ fontSize: 18, fontWeight: 850, opacity: 0.72 }}>AI card</div>
				<div style={{ fontSize: 30, lineHeight: 1.02, fontWeight: 950, marginTop: 18 }}>
					What transfers in ionic bonding?
				</div>
			</div>
			<div
				style={{
					position: "absolute",
					left: 62,
					top: 760,
					width: 370,
					opacity: ease(frame, 530, 542) * ease(frame, 570, 584, 1, 0),
					transform: `scale(${0.72 + insightPop * 0.28}) rotate(-5deg)`,
					zIndex: 14,
				}}
			>
				<MiniCard delay={530}>
					<div style={{ color: colors.orange, fontSize: 16, fontWeight: 900 }}>AI found your weak spot</div>
					<div style={{ fontSize: 28, fontWeight: 950, lineHeight: 1.05, marginTop: 12 }}>
						Revise Chemistry next.
					</div>
				</MiniCard>
			</div>
		</>
	);
};

const Background = () => {
	const frame = useCurrentFrame();
	const pulse = Math.sin(frame / 18) * 0.5 + 0.5;
	return (
		<AbsoluteFill
			style={{
				background:
					"radial-gradient(circle at 50% 28%, rgba(255,255,255,0.10), transparent 32%), linear-gradient(180deg, #0B0E14 0%, #151A23 48%, #0B0E14 100%)",
				overflow: "hidden",
			}}
		>
			<div
				style={{
					position: "absolute",
					inset: -80,
					backgroundImage:
						"linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.035) 1px, transparent 1px)",
					backgroundSize: "64px 64px",
					transform: `translateY(${frame * -0.32}px)`,
					opacity: 0.32 + pulse * 0.1,
				}}
			/>
		</AbsoluteFill>
	);
};

const RecallAd = () => {
	const frame = useCurrentFrame();
	const screen = getScreen(frame);
	const finalFade = ease(frame, 570, 590);

	return (
		<AbsoluteFill style={{ color: colors.text }}>
			<Background />

			<Caption start={0} end={55} size={74} top={116}>
				You studied it.
				<br />
				So why did you forget it?
			</Caption>
			<Caption start={55} end={112} size={62} top={128} accent={colors.orange}>
				Exams close?
				<br />
				No revision plan?
			</Caption>
			<Caption start={112} end={170} size={62} top={116}>
				Recall turns revision into a plan.
			</Caption>
			<Caption start={178} end={250} size={58} top={112}>
				It tells you what to revise today.
			</Caption>
			<Caption start={252} end={315} size={54} top={112}>
				Organize subjects, chapters, and weak topics.
			</Caption>
			<Caption start={315} end={394} size={56} top={112}>
				Turn notes into flashcards with AI.
			</Caption>
			<Caption start={394} end={466} size={56} top={112}>
				Then practise until it sticks.
			</Caption>
			<Caption start={466} end={528} size={54} top={112}>
				Track past papers and mistakes.
			</Caption>
			<Caption start={528} end={574} size={54} top={112}>
				Know exactly what needs work.
			</Caption>

			<PhoneFrame screen={screen} />
			<PopOutLayer />

			<Sequence from={570}>
				<AbsoluteFill
					style={{
						background: `rgba(11,14,20,${finalFade * 0.84})`,
						opacity: finalFade,
						zIndex: 30,
						display: "grid",
						placeItems: "center",
						fontFamily:
							"Outfit, Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, sans-serif",
					}}
				>
					<Img
						src={staticFile("assets/recall-light.png")}
						style={{ width: 172, height: 172, borderRadius: 42, marginBottom: 24 }}
					/>
					<div style={{ fontSize: 82, fontWeight: 950, lineHeight: 0.9 }}>Download Recall</div>
					<div style={{ color: colors.muted, fontSize: 36, fontWeight: 800, marginTop: 20 }}>
						Coming soon
					</div>
				</AbsoluteFill>
			</Sequence>
		</AbsoluteFill>
	);
};

export const RemotionRoot: React.FC = () => {
	return (
		<>
			<Composition
				id="RecallAd"
				component={RecallAd}
				durationInFrames={DURATION}
				fps={FPS}
				width={1080}
				height={1920}
			/>
		</>
	);
};
