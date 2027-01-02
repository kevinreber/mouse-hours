// Makes the sounds away from the game's own thread, so building them never costs a frame.
import { make, speech } from './synth.js';
onmessage = ({ data: { key, name, i, text, voice } }) => { const x = text ? speech(text, voice) : make(name, i); postMessage({ key, x }, [x.buffer]); };
