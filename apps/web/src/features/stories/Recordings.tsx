import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { Button, Field, uiStyles as ui, useAction } from "../../ui/ui.tsx";
import styles from "./Stories.module.css";
import { dayWords } from "./words.ts";

/** A sound recording with a story or with a recipe. */
export type RecordingView = {
  id: string;
  name: string;
  url: string;
  addedByName: string | null;
  createdAt: string | Date;
};

/** What the recordings of one story or of one recipe ask the site to do. */
export type RecordingActions = {
  /** Sends a recording. The page then gets the story or the recipe again. */
  add(sound: Blob, name: string): Promise<void>;
  remove(id: string): Promise<void>;
  restore(id: string): Promise<void>;
};

const MAX_BYTES = 30 * 1024 * 1024;
const SOUND_TYPES = "audio/*,.m4a,.mp3,.wav,.ogg,.oga,.webm,.aac";

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/**
 * The player of one recording: a button, the line of the recording and the time.
 * The page draws it, so each browser shows the same quiet controls.
 */
function Player({
  src,
  name,
  problem = "This browser cannot play the recording. Try a different browser.",
}: {
  src: string;
  name: string;
  /** What the page says when the browser cannot play the sound. */
  problem?: string;
}) {
  const audio = useRef<HTMLAudioElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [at, setAt] = useState(0);
  // A new recording from a browser can have no length until the browser played all of it.
  const [length, setLength] = useState<number | null>(null);
  const [hasProblem, setHasProblem] = useState(false);

  function toggle() {
    const sound = audio.current;
    if (sound === null) {
      return;
    }
    if (sound.paused) {
      sound.play().catch(() => setHasProblem(true));
    } else {
      sound.pause();
    }
  }

  return (
    <div className={styles.player}>
      {/* biome-ignore lint/a11y/useMediaCaption: the family has no captions for a voice recording. */}
      <audio
        ref={audio}
        preload="metadata"
        src={src}
        onPlay={() => {
          setHasProblem(false);
          setIsPlaying(true);
        }}
        onPause={() => setIsPlaying(false)}
        onEnded={(event) => {
          setIsPlaying(false);
          setLength(Math.round(event.currentTarget.currentTime));
          setAt(Math.round(event.currentTarget.currentTime));
        }}
        onTimeUpdate={(event) => setAt(Math.floor(event.currentTarget.currentTime))}
        onDurationChange={(event) => {
          const seconds = event.currentTarget.duration;
          setLength(Number.isFinite(seconds) ? Math.round(seconds) : null);
        }}
        onError={() => setHasProblem(true)}
      />
      <button
        type="button"
        className={`${ui.button} ${ui.quiet} ${styles.playerButton}`}
        aria-label={`${isPlaying ? "Pause" : "Play"} “${name}”`}
        onClick={toggle}
      >
        {isPlaying ? "Pause" : "Play"}
      </button>
      {length !== null && length > 0 ? (
        <input
          className={styles.playerLine}
          type="range"
          aria-label={`The place in “${name}”`}
          aria-valuetext={`${clock(at)} of ${clock(length)}`}
          min={0}
          max={length}
          value={Math.min(at, length)}
          onChange={(event) => {
            const sound = audio.current;
            if (sound !== null) {
              sound.currentTime = Number(event.target.value);
              setAt(Number(event.target.value));
            }
          }}
        />
      ) : null}
      <span className={styles.playerTime}>
        {clock(at)}
        {length !== null && length > 0 && ` / ${clock(length)}`}
      </span>
      {hasProblem && (
        <p className={styles.playerProblem} role="alert">
          {problem}
        </p>
      )}
    </div>
  );
}

function OneRecording({
  recording,
  actions,
}: {
  recording: RecordingView;
  actions: RecordingActions;
}) {
  const [isRemoved, setIsRemoved] = useState(false);
  const action = useAction();
  if (isRemoved) {
    return (
      <li className={styles.recording}>
        <p>The recording “{recording.name}” is removed.</p>
        {action.message}
        <Button
          plain
          busy={action.busy}
          onClick={() =>
            void action.run(async () => {
              await actions.restore(recording.id);
              setIsRemoved(false);
              return undefined;
            })
          }
        >
          Put the recording back
        </Button>
      </li>
    );
  }
  return (
    <li className={styles.recording}>
      <p className={styles.recordingName}>{recording.name}</p>
      <Player src={recording.url} name={recording.name} />
      <p className={ui.note}>
        {recording.addedByName ?? "A member"} added it on {dayWords(recording.createdAt)}.
      </p>
      {action.message}
      <Button
        plain
        busy={action.busy}
        aria-label={`Remove the recording “${recording.name}”`}
        onClick={() =>
          void action.run(async () => {
            await actions.remove(recording.id);
            setIsRemoved(true);
            return undefined;
          })
        }
      >
        Remove the recording
      </Button>
    </li>
  );
}

/**
 * The form for a new recording. The member records with the microphone or chooses a sound file,
 * then says what the recording is.
 */
function AddRecording({
  about,
  onAdd,
}: {
  about: "story" | "recipe";
  onAdd: RecordingActions["add"];
}) {
  const fileId = useId();
  const [step, setStep] = useState<"start" | "recording" | "name">("start");
  const [seconds, setSeconds] = useState(0);
  const [sound, setSound] = useState<Blob | null>(null);
  const [soundUrl, setSoundUrl] = useState<string | null>(null);
  const [name, setName] = useState("");
  const recorder = useRef<MediaRecorder | null>(null);
  const action = useAction();
  const canRecord =
    typeof MediaRecorder !== "undefined" && navigator.mediaDevices?.getUserMedia !== undefined;

  // The clock of the recording.
  useEffect(() => {
    if (step !== "recording") {
      return;
    }
    const timer = setInterval(() => setSeconds((now) => now + 1), 1000);
    return () => clearInterval(timer);
  }, [step]);

  // The microphone stops when the member leaves the page.
  useEffect(
    () => () => {
      const now = recorder.current;
      if (now !== null && now.state !== "inactive") {
        now.ondataavailable = null;
        now.onstop = null;
        now.stop();
      }
      for (const track of now?.stream.getTracks() ?? []) {
        track.stop();
      }
    },
    [],
  );

  // The browser keeps the sound of a preview until the page gives it back.
  useEffect(() => {
    if (sound === null) {
      setSoundUrl(null);
      return;
    }
    const url = URL.createObjectURL(sound);
    setSoundUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [sound]);

  function take(taken: Blob) {
    if (taken.size > MAX_BYTES) {
      throw new Error("A recording can be 30 MB at most. That is about 30 minutes of speech.");
    }
    setSound(taken);
    setStep("name");
  }

  function record() {
    void action.run(async () => {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true }).catch(() => {
        throw new Error(
          "The browser did not let the site use the microphone. Allow the microphone for this site, or choose a sound file.",
        );
      });
      // Each browser can play MP4 sound. An older browser records WebM only.
      const type = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm"].find((one) =>
        MediaRecorder.isTypeSupported(one),
      );
      const made = new MediaRecorder(stream, type === undefined ? {} : { mimeType: type });
      const parts: Blob[] = [];
      made.ondataavailable = (event) => {
        if (event.data.size > 0) {
          parts.push(event.data);
        }
      };
      made.onstop = () => {
        for (const track of stream.getTracks()) {
          track.stop();
        }
        void action.run(async () => {
          take(new Blob(parts, { type: made.mimeType }));
          return undefined;
        });
      };
      recorder.current = made;
      made.start();
      setSeconds(0);
      setStep("recording");
      return undefined;
    });
  }

  function save(event: FormEvent) {
    event.preventDefault();
    void action.run(async () => {
      if (sound === null) {
        return undefined;
      }
      if (name.trim() === "") {
        throw new Error("Say what the recording is.");
      }
      await onAdd(sound, name.trim());
      setSound(null);
      setName("");
      setStep("start");
      return `The recording is with the ${about}.`;
    });
  }

  if (step === "recording") {
    return (
      <div className={`${ui.stack} ${styles.recordingAdd}`}>
        <p aria-live="polite">
          <b>The site records.</b> {clock(seconds)}
        </p>
        <div>
          <Button onClick={() => recorder.current?.stop()}>Stop the recording</Button>
        </div>
      </div>
    );
  }

  if (step === "name" && sound !== null) {
    return (
      <form className={`${ui.stack} ${styles.recordingAdd}`} onSubmit={save} noValidate>
        {soundUrl !== null && (
          <Player
            src={soundUrl}
            name="The new recording"
            problem="This browser cannot play the file. Make sure that it is a sound file."
          />
        )}
        <Field
          label="What is the recording?"
          hint={
            about === "story"
              ? "For example “Peg tells the story”."
              : "For example “Peg says how she makes it”."
          }
          maxLength={120}
          autoComplete="off"
          value={name}
          onChange={(event) => setName(event.target.value)}
          problemId={action.problemId}
        />
        {action.message}
        <div className={ui.actions}>
          <Button type="submit" busy={action.busy}>
            {action.busy ? "Adding…" : "Add the recording"}
          </Button>
          <Button
            plain
            onClick={() => {
              setSound(null);
              setName("");
              setStep("start");
            }}
          >
            Do not keep it
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className={`${ui.stack} ${styles.recordingAdd}`}>
      {action.message}
      <div className={ui.actions}>
        {canRecord && (
          <Button quiet busy={action.busy} onClick={record}>
            Record now
          </Button>
        )}
        <span>
          <input
            className={ui.file}
            id={fileId}
            type="file"
            accept={SOUND_TYPES}
            aria-describedby={action.problemId}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file !== undefined) {
                void action.run(async () => {
                  take(file);
                  setName(file.name.replace(/\.[^.]+$/, "").slice(0, 120));
                  return undefined;
                });
              }
            }}
          />
          <label className={canRecord ? ui.plain : `${ui.button} ${ui.quiet}`} htmlFor={fileId}>
            Choose a sound file
          </label>
        </span>
      </div>
    </div>
  );
}

/**
 * The sound recordings of a story or of a recipe: a relative tells it in their own voice.
 * `about` is the word for the thing: "story" or "recipe".
 */
export function Recordings({
  about = "story",
  recordings,
  actions,
}: {
  about?: "story" | "recipe";
  recordings: readonly RecordingView[];
  actions: RecordingActions;
}) {
  return (
    <section className={styles.recordings} aria-labelledby="story-recordings">
      <h2 className={ui.sectionTitle} id="story-recordings">
        Recordings
      </h2>
      {recordings.length === 0 ? (
        <p className={styles.photosNote}>
          {about === "story"
            ? "This story has no recording yet. A relative can tell the story in their own voice."
            : "This recipe has no recording yet. A relative can say how they make it, in their own voice."}
        </p>
      ) : (
        <ul className={styles.recordingList}>
          {recordings.map((recording) => (
            <OneRecording key={recording.id} recording={recording} actions={actions} />
          ))}
        </ul>
      )}
      <AddRecording about={about} onAdd={actions.add} />
    </section>
  );
}
