// main.js
// Lógica para carregar, exibir e manipular a partitura MusicXML.

import { OpenSheetMusicDisplay } from 'opensheetmusicdisplay';
import JSZip from 'jszip';

// Referências aos elementos do DOM
const mxlFileInput = document.getElementById('mxlFileInput');
const fileNameSpan = document.getElementById('fileName');
const osmdContainer = document.getElementById('osmdContainer');
const loadingMessage = document.getElementById('loadingMessage');
const errorMessage = document.getElementById('errorMessage');
const nextNoteButton = document.getElementById('nextNoteButton');
const noteList = document.getElementById('noteList');

let osmd = null;
let reportItemCount = 0;
const noteNames = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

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

function getNoteName(fundamentalNote) {
    return noteNames[fundamentalNote];
}

/**
 * Extrai todas as notas e pausas na posição atual do cursor e gera um item de relatório.
 * @returns {string} Uma string formatada com as notas e pausas encontradas.
 */
function generateReportItem() {
    const currentVoiceEntries = osmd.cursor.iterator.CurrentVoiceEntries;

    if (!currentVoiceEntries || currentVoiceEntries.length === 0) {
        return "Pausa";
    }

    const notesInColumn = [];

    for (const voiceEntry of currentVoiceEntries) {
        if (!voiceEntry.notes) continue;

        for (const note of voiceEntry.notes) {
            if (note.isRest()) {
                notesInColumn.push("Pausa");
            } else if (note.Pitch) {
                const pitch = note.Pitch;
                const noteName = getNoteName(pitch.FundamentalNote);
                const adjustedOctave = pitch.Octave + 3;
                notesInColumn.push(`${noteName}${adjustedOctave}`);
            }
        }
    }

    if (notesInColumn.length === 0) {
        return "Pausa";
    }

    const uniqueNotes = Array.from(new Set(notesInColumn));
    return uniqueNotes.join(', ');
}

function updateReport() {
    const notesInColumn = generateReportItem();
    reportItemCount++;

    const listItem = document.createElement('li');
    listItem.textContent = notesInColumn;
    noteList.appendChild(listItem);

    console.log(`Relatório atualizado: ${notesInColumn}`);
}

/**
 * Aplica os estilos customizados ao cursor do OSMD via JavaScript.
 */
function applyCustomCursorStyle() {
    if (osmd && osmd.cursor && osmd.cursor.cursorElement) {
        const cursorElement = osmd.cursor.cursorElement;

        // Estilo básico do cursor
        cursorElement.style.width = '5px';
        cursorElement.style.backgroundColor = 'rgba(247, 56, 8, 0.2)';
        cursorElement.style.border = '1px solid blue';

        // Ajuste de posição vertical para alinhar com o centro das notas
        // O valor de 'translateY' pode ser ajustado conforme necessário
        cursorElement.style.transform = 'translateY(-50%)';
    }
}
function resetSystem() {
    reportItemCount = 0;
    noteList.innerHTML = '';
    osmd.cursor.show();
    osmd.cursor.reset();
    nextNoteButton.disabled = false;
    
    // APLICAR O ESTILO NA INICIALIZAÇÃO
    applyCustomCursorStyle();
    
    console.log('Sistema reiniciado. Clique em "Avançar Cursor" para começar.');
}

// -----------------------------------------------------------------------------
// Lógica de Carregamento da Partitura
// -----------------------------------------------------------------------------

mxlFileInput.addEventListener('change', async (event) => {
    const file = event.target.files[0];
    if (!file) {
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
            throw new Error('Arquivo XML principal não encontrado dentro do .mxl.');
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
                drawCursor: true
            });
        } else {
            osmd.clear();
        }

        await osmd.load(musicXmlContent);
        osmd.render();

        osmd.cursor.show();
        osmd.cursor.reset();

        // APLICAR O ESTILO APÓS O CARREGAMENTO
        applyCustomCursorStyle();

        reportItemCount = 0;
        noteList.innerHTML = '';
        updateReport();

        nextNoteButton.disabled = false;

        console.log('Partitura carregada e renderizada. Sistema pronto para uso.');
        hideMessage(loadingMessage);

    } catch (error) {
        console.error('Erro ao processar o arquivo .mxl:', error);
        hideMessage(loadingMessage);
        showMessage(errorMessage, `Erro ao carregar a partitura: ${error.message}`);
        osmdContainer.innerHTML = '';
    }
});

// Event listener para o botão de avançar
nextNoteButton.addEventListener('click', () => {
    if (!osmd || nextNoteButton.disabled) return;

    if (osmd.cursor.iterator.endReached) {
        console.log("Fim da partitura. Reiniciando...");
        resetSystem();
    } else {
        osmd.cursor.next();
        
        // APLICAR O ESTILO APÓS CADA MOVIMENTO
        applyCustomCursorStyle();
        
        updateReport();
    }
});

// Adiciona um listener para redimensionamento da janela
window.addEventListener('resize', () => {
    if (osmd) {
        osmd.render();
    }
});