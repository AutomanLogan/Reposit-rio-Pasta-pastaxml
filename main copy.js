// main.js
// Lógica para carregar, exibir e extrair dados da partitura MusicXML.

import { OpenSheetMusicDisplay } from 'opensheetmusicdisplay';
import JSZip from 'jszip';

// Referências aos elementos do DOM
const mxlFileInput = document.getElementById('mxlFileInput');
const fileNameSpan = document.getElementById('fileName');
const osmdContainer = document.getElementById('osmdContainer');
const loadingMessage = document.getElementById('loadingMessage');
const errorMessage = document.getElementById('errorMessage');
const noteReportContainer = document.getElementById('noteReportContainer');

let osmd = null; // Para armazenar a instância do OpenSheetMusicDisplay

// -----------------------------------------------------------------------------
// Funções de Utilitário
// -----------------------------------------------------------------------------

/**
 * Exibe ou oculta mensagens de status na tela.
 * @param {HTMLElement} element O elemento HTML da mensagem.
 * @param {string} text O texto a ser exibido (opcional).
 */
function showMessage(element, text = '') {
    element.textContent = text;
    element.classList.remove('hidden');
}

/**
 * Oculta uma mensagem na tela.
 * @param {HTMLElement} element O elemento HTML da mensagem.
 */
function hideMessage(element) {
    element.classList.add('hidden');
    element.textContent = ''; // Limpa o texto ao ocultar
}

/**
 * Mapeia o valor numérico da nota para o nome da nota (C, D, E...).
 */
const noteNames = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
function getNoteName(fundamentalNote) {
    return noteNames[fundamentalNote];
}

/**
 * Extrai todas as notas da partitura e as retorna em um array.
 */
function extractNotes() {
    if (!osmd || !osmd.sheet) {
        return [];
    }

    const notesData = [];
    const sourceMeasures = osmd.sheet.SourceMeasures;

    if (!sourceMeasures) {
        return [];
    }

    sourceMeasures.forEach((measure, measureIndex) => {
        if (!measure.VerticalSourceStaffEntryContainers) return;

        measure.VerticalSourceStaffEntryContainers.forEach((container) => {
            if (!container.StaffEntries) return;

            container.StaffEntries.forEach((staffEntry) => {
                if (!staffEntry.VoiceEntries) return;

                staffEntry.VoiceEntries.forEach((voiceEntry) => {
                    if (!voiceEntry.Notes) return;

                    voiceEntry.Notes.forEach((note) => {
                        if (!note.isRest()) {
                            const pitch = note.Pitch;
                            
                            notesData.push({
                                measure: measureIndex + 1,
                                fundamentalNote: pitch.FundamentalNote,
                                octave: pitch.Octave,
                                midi: (pitch.Octave + 1) * 12 + pitch.FundamentalNote, 
                                length: note.Length.RealValue
                            });
                        }
                    });
                });
            });
        });
    });

    return notesData;
}

/**
 * Formata e exibe o relatório de notas na página.
 * @param {Array} notes Um array de objetos de nota.
 */
function displayNotesReport(notes) {
    if (notes.length === 0) {
        noteReportContainer.innerHTML = 'Nenhuma nota encontrada na partitura.';
        return;
    }

    // Cria um array de strings formatadas, como "C4", "G4", etc.
    const formattedNotes = notes.map(note => {
        const noteName = getNoteName(note.fundamentalNote);
        // AQUI ESTÁ A MUDANÇA: adicionamos 3 à oitava para que C1 se torne C4
        const adjustedOctave = note.octave + 1;
        return `${noteName}${adjustedOctave}`;
    });

    // Cria uma lista HTML com as notas, separadas por vírgula
    noteReportContainer.innerHTML = `
        <h3>Notas Encontradas</h3>
        <p>
            ${formattedNotes.join(', ')}
        </p>
    `;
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

        const allNotes = extractNotes();
        displayNotesReport(allNotes);
        
        console.log('Partitura carregada e renderizada com sucesso!');
        hideMessage(loadingMessage);

    } catch (error) {
        console.error('Erro ao processar o arquivo .mxl:', error);
        hideMessage(loadingMessage);
        showMessage(errorMessage, `Erro ao carregar a partitura: ${error.message}`);
        osmdContainer.innerHTML = '';
    }
});

// Adiciona um listener para redimensionamento da janela
window.addEventListener('resize', () => {
    if (osmd) {
        osmd.render();
    }
});