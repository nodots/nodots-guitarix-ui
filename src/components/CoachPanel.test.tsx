import { render, screen } from "@testing-library/react";
import { CoachView } from "./CoachPanel";
import { parseSnapshot, type CoachSnapshot } from "../coach/snapshot";

const PLAYING: CoachSnapshot = {
  title: "The Act We Act",
  position: 75.4,
  song: "E5",
  next: { chord: "A5", in: 1.2 },
  played: "E5",
  match: true,
  checked: 10,
  matched: 7,
};

describe("CoachView", () => {
  it("shows the song's chord, the played chord, the next chord and the score", () => {
    render(<CoachView status="open" snapshot={PLAYING} />);
    expect(screen.getByText("The Act We Act · 1:15")).toBeInTheDocument();
    expect(screen.getByLabelText("Song chord")).toHaveTextContent("E5");
    expect(screen.getByLabelText("You chord")).toHaveTextContent("E5");
    expect(screen.getByLabelText("Feedback")).toHaveTextContent("✓ Right chord");
    expect(screen.getByLabelText("Next chord")).toHaveTextContent("Next: A5 in 1.2 s");
    expect(screen.getByLabelText("Score")).toHaveTextContent("Score: 70%");
  });

  it("names the right chord on a mismatch", () => {
    render(<CoachView status="open" snapshot={{ ...PLAYING, song: "D", played: "A", match: false }} />);
    expect(screen.getByLabelText("Feedback")).toHaveTextContent("✗ Chord is D, not A");
  });

  it("asks for the track when it isn't playing, and shows no chord as a dash", () => {
    render(<CoachView status="open" snapshot={{ ...PLAYING, position: null, song: null, next: null, played: "N", match: null }} />);
    expect(screen.getByText(/Play “The Act We Act” and the coach will follow it. You: –/)).toBeInTheDocument();
  });

  it("says when the coach isn't running", () => {
    render(<CoachView status="offline" snapshot={null} />);
    expect(screen.getByText("Coach not running.")).toBeInTheDocument();
  });
});

describe("parseSnapshot", () => {
  it("accepts what coach_server.py sends, extra fields included", () => {
    // recorded from the Pi's GET /coach/state on 2026-11-28
    const recorded = {
      title: "The Act We Act", position: null, song: null, next: null, played: "N",
      match: null, checked: 0, matched: 0, confidence: 29.1,
    };
    expect(parseSnapshot(recorded)).toEqual({
      title: "The Act We Act", position: null, song: null, next: null, played: "N", match: null, checked: 0, matched: 0,
    });
  });

  it("rejects malformed events", () => {
    expect(() => parseSnapshot({ ...PLAYING, played: 3 })).toThrow(/played/);
    expect(() => parseSnapshot({ ...PLAYING, next: { chord: "A" } })).toThrow(/next/);
    expect(() => parseSnapshot("x")).toThrow(/event/);
  });
});
