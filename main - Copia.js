// main.js
// Lógica para carregar, exibir e manipular a partitura MusicXML com MIDI.

import { OpenSheetMusicDisplay } from 'opensheetmusicdisplay';
import JSZip from 'jszip';

// Referências aos elementos do DOM
const mxlFileInput = document.getElementById('mxlFileInput');
const fileNameSpan = document.getElementById('fileName');
const osmdContainer = document.getElementById('osmdContainer');
const loadingMessage = document.getElementById('loadingMessage');
const errorMessage = document.getElementById('errorMessage');
const midiStatus = document.getElementById('midiStatus');

let osmd = null;
let currentNoteIndex = 0;
let graphicalNotes = [];
let isMidiInitialized = false;

// -----------------------------------------------------------------------------
// Funções de Utilitário
// -----------------------------------------------------------------------------

function showMessage(element, text = '') {
    element.textContent = text;
    element.classList.remove('hidden');
}

function hideMessage(element) {
    element.classList.add('hidden');
    element.textContent = '';
}

/**
 * Obtém todas as notas da partitura em uma lista linear.
 * @param {OpenSheetMusicDisplay} osmd
 * @returns {Array} Uma lista de objetos graphicalNote.
 */
function getAllNotes(osmd) {
    if (!osmd || !osmd.graphic) {
        return [];
    }

    const notes = [];
    const graphicalMeasures = osmd.graphic.MeasureList;

    for (const graphicalMeasure of graphicalMeasures) {
        for (const staffEntry of graphicalMeasure) {
            if (!staffEntry.staffEntries) continue;
            for (const entry of staffEntry.staffEntries) {
                if (!entry.graphicalVoiceEntries) continue;
                for (const voiceEntry of entry.graphicalVoiceEntries) {
                    if (!voiceEntry.notes) continue;
                    for (const graphicalNote of voiceEntry.notes) {
                        if (graphicalNote.sourceNote && graphicalNote.sourceNote.Pitch) {
                            notes.push(graphicalNote);
                        }
                    }
                }
            }
        }
    }
    return notes;
}

/**
 * Limpa a cor de todas as notas da partitura.
 */
function resetNotesColor() {
    for (const note of graphicalNotes) {
        const notehead = note.notehead;
        if (notehead && notehead.svgElement) {
            notehead.svgElement.style.fill = 'black';
            notehead.svgElement.style.stroke = 'black';
        }
    }
}

/**
 * Altera a cor de uma nota específica.
 * @param {object} note O objeto graphicalNote a ser colorido.
 * @param {string} color A cor a ser aplicada.
 */
function colorNote(note, color) {
    const notehead = note.notehead;
    if (notehead && notehead.svgElement) {
        notehead.svgElement.style.fill = color;
        notehead.svgElement.style.stroke = color;
    }
}

// -----------------------------------------------------------------------------
// Lógica MIDI
// -----------------------------------------------------------------------------

async function initMidi() {
    if (isMidiInitialized) return;

    if (!navigator.requestMIDIAccess) {
        midiStatus.textContent = 'Web MIDI API não suportada neste navegador.';
        midiStatus.classList.add('error');
        return;
    }

    try {
        const midiAccess = await navigator.requestMIDIAccess();
        const inputs = midiAccess.inputs.values();

        if (midiAccess.inputs.size === 0) {
            midiStatus.textContent = 'Nenhum dispositivo MIDI encontrado.';
            midiStatus.classList.add('error');
            console.log('Nenhum dispositivo MIDI encontrado.');
            return;
        }

        for (const input of inputs) {
            input.onmidimessage = onMidiMessage;
            midiStatus.textContent = `Conectado ao dispositivo MIDI: ${input.name}`;
            midiStatus.classList.remove('error');
            isMidiInitialized = true;
            console.log(`MIDI Input conectado: ${input.name}. Aguardando notas...`);
        }
    } catch (e) {
        midiStatus.textContent = 'Erro ao acessar dispositivos MIDI.';
        midiStatus.classList.add('error');
        console.error('Erro ao acessar dispositivos MIDI:', e);
    }
}

function onMidiMessage(event) {
    const [command, note, velocity] = event.data;
    const noteOn = command === 144;
    const noteOff = command === 128;

    if (noteOn && velocity > 0) {
        console.log(`[MIDI] Nota recebida: ${note}`);
        checkNote(note);
    }
}

function checkNote(midiNote) {
    if (!osmd || graphicalNotes.length === 0) {
        console.warn("Partitura não carregada ou não possui notas.");
        return;
    }

    const currentNote = graphicalNotes[currentNoteIndex];
    if (!currentNote) {
        console.log("[JOGO] Fim da partitura. Reiniciando...");
        resetGame();
        return;
    }

    const pitch = currentNote.sourceNote.Pitch;
    const scoreMidi = (pitch.Octave + 3) * 12 + pitch.FundamentalNote;

    console.log(`[JOGO] Comparando: MIDI recebido = ${midiNote} | Partitura esperada = ${scoreMidi}`);

    if (midiNote === scoreMidi) {
        console.log('[JOGO] Notas coincidem! Avançando para a próxima.');
        colorNote(currentNote, 'green');

        currentNoteIndex++;
        
        if (currentNoteIndex >= graphicalNotes.length) {
            setTimeout(resetGame, 1000);
            return;
        }

        osmd.cursor.next();
    } else {
        console.log('[JOGO] Notas não coincidem. Tente novamente.');
    }
}

/**
 * Reseta o jogo e o cursor para o início.
 */
function resetGame() {
    currentNoteIndex = 0;
    resetNotesColor();
    osmd.cursor.reset();
    osmd.cursor.show();
    
    // APLICAÇÃO DO ESTILO DO CURSOR AQUI
    if (osmd.cursor.cursorElement) {
        osmd.cursor.cursorElement.style.width = '1px';
    }

    console.log('[JOGO] Jogo reiniciado.');
}

// -----------------------------------------------------------------------------
// Lógica de Carregamento da Partitura
// -----------------------------------------------------------------------------

mxlFileInput.addEventListener('change', async (event) => {
    const file = event.target.files[0];
    if (!file) {
        fileNameSpan.textContent = 'Nenhum arquivo selecionado';
        hideMessage(loadingMessage);
        hideMessage(errorMessage);
        if (osmd) {
            osmd.clear();
            osmdContainer.innerHTML = '';
        }
        return;
    }

    fileNameSpan.textContent = file.name;
    hideMessage(errorMessage);
    showMessage(loadingMessage);
    osmdContainer.innerHTML = '';

    try {
        const zip = await JSZip.loadAsync(file);
        const musicXmlEntry = Object.values(zip.files).find(entry =>
            entry.name.endsWith('.xml') && !entry.dir && !entry.name.includes('META-INF')
        );

        if (!musicXmlEntry) {
            throw new Error('Arquivo XML principal não encontrado dentro do .mxl. Verifique o conteúdo do ZIP.');
        }

        const musicXmlContent = await musicXmlEntry.async("string");

        if (!osmd) {
            osmd = new OpenSheetMusicDisplay(osmdContainer, {
                backend: "svg",
                drawingParameters: "compacttight",
                drawTitle: true,
                drawSubtitle: true,
                drawComposer: true,
                drawLyricist: true,
                autoResize: true,
            });
        } else {
            osmd.clear();
        }

        await osmd.load(musicXmlContent);
        osmd.render();

        osmd.cursor.show();
        osmd.cursor.reset();

        // APLICAÇÃO DO ESTILO DO CURSOR AQUI
        if (osmd.cursor.cursorElement) {
            osmd.cursor.cursorElement.style.width = '1px';
        }

        graphicalNotes = getAllNotes(osmd);
        currentNoteIndex = 0;
        resetNotesColor();
        
        console.log('Partitura carregada. ' + graphicalNotes.length + ' notas encontradas.');
        hideMessage(loadingMessage);

        initMidi();

    } catch (error) {
        console.error('Erro ao processar o arquivo .mxl:', error);
        hideMessage(loadingMessage);
        showMessage(errorMessage, `Erro ao carregar a partitura: ${error.message}`);
        osmdContainer.innerHTML = '';
    }
});