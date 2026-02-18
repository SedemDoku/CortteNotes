import React, { useRef, useEffect, useState } from 'react';
import { StyleSheet, View, Text, TouchableOpacity, ActivityIndicator, useWindowDimensions, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCanvasHistory } from '@/hooks/useCanvasHistory';
import { useCanvasRef, ImageFormat } from '@shopify/react-native-skia';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import DrawingToolbar from '@/components/DrawingToolbar';
import type { InputMode } from '@/components/DrawingToolbar';
import { DrawingOptions, ToolType, DEFAULT_ERASER_SIZE } from '@/types/drawing';
import DrawingCanvas from '@/components/DrawingCanvas';

const getNoteKey = (id: string) => `NOTE_DATA_${id}`;


export default function NotePage() {
    const router = useRouter();
    const { id, name } = useLocalSearchParams<{ id?: string; name?: string }>();
    const { width: screenWidth, height: screenHeight } = useWindowDimensions();
    const history = useCanvasHistory();
    const canvasRef = useCanvasRef();
    const noteKey = id ? getNoteKey(id) : '';
    const firstLoad = useRef(true);
    const [loading, setLoading] = useState(true);
    const [inputMode, setInputMode] = useState<InputMode>('hybrid');
    const [toolType, setToolType] = useState<ToolType>('pen');
    const [eraserSize, setEraserSize] = useState(DEFAULT_ERASER_SIZE);
    const [pageCount, setPageCount] = useState(1);
    const [options, setOptions] = useState<Partial<DrawingOptions>>({
        size: 10,
        color: '#000000',
        thinning: 0.6,
        smoothing: 0.5,
        streamline: 0.5,
        simulatePressure: false,
    });

    // Responsive page sizing (same as Draw tab)
    const toolbarHeight = 250;
    const headerHeight = 80;
    const pageDimsRef = useRef<{ pageWidth: number; pageHeight: number } | null>(null);
    if (!pageDimsRef.current) {
        const portraitW = Math.min(screenWidth, screenHeight);
        const portraitH = Math.max(screenWidth, screenHeight);
        const availW = portraitW - 16 * 2;
        const availH = portraitH - toolbarHeight - headerHeight - 16 * 2;
        let pw: number, ph: number;
        const A4_RATIO = 595.28 / 841.89;
        if (availW / availH < A4_RATIO) {
            pw = availW;
            ph = availW / A4_RATIO;
        } else {
            ph = availH;
            pw = availH * A4_RATIO;
        }
        pageDimsRef.current = { pageWidth: Math.round(pw), pageHeight: Math.round(ph) };
    }
    const { pageWidth, pageHeight } = pageDimsRef.current;

    // Load note data on mount
    useEffect(() => {
        if (!noteKey) return;
        (async () => {
            setLoading(true);
            try {
                const raw = await AsyncStorage.getItem(noteKey);
                if (raw) {
                    const data = JSON.parse(raw);
                    setPageCount(data.pages || 1);
                    history.setStrokes(data.strokes || []);
                }
            } catch { }
            setLoading(false);
        })();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [noteKey]);

    // Save note data on strokes/pageCount change
    useEffect(() => {
        if (!noteKey || firstLoad.current) {
            firstLoad.current = false;
            return;
        }
        AsyncStorage.setItem(noteKey, JSON.stringify({
            pages: pageCount,
            strokes: history.strokes,
        }));
    }, [history.strokes, pageCount, noteKey]);

    // Export logic (same as Draw tab)
    const handleExport = async () => {
        try {
            const image = canvasRef.current?.makeImageSnapshot();
            if (!image) {
                Alert.alert('Error', 'Could not capture canvas.');
                return;
            }
            const base64 = image.encodeToBase64(ImageFormat.PNG);
            const fileName = `note_${id}_${Date.now()}.png`;
            const file = new File(Paths.document, fileName);
            if (file.exists) file.delete();
            file.create();
            file.write(base64, { encoding: 'base64' });
            const available = await Sharing.isAvailableAsync();
            if (available) {
                await Sharing.shareAsync(file.uri, { mimeType: 'image/png' });
            } else {
                Alert.alert('Saved', `Image saved to ${fileName}`);
            }
        } catch (e: any) {
            Alert.alert('Export Error', e.message ?? 'Failed to export image.');
        }
    };

    const handleAddPage = () => setPageCount((prev) => prev + 1);

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.headerRow}>
                <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
                    <Text style={styles.backBtnText}>{'←'}</Text>
                </TouchableOpacity>
                <Text style={styles.title} numberOfLines={1}>{name || 'Note'}</Text>
                <View style={{ width: 40 }} />
            </View>
            <DrawingToolbar
                onUndo={history.undo}
                onRedo={history.redo}
                onClear={history.clear}
                canUndo={history.canUndo}
                canRedo={history.canRedo}
                onColorChange={(color) => setOptions((prev) => ({ ...prev, color }))}
                onSizeChange={(size) => setOptions((prev) => ({ ...prev, size }))}
                currentColor={options.color || '#000000'}
                currentSize={options.size || 8}
                inputMode={inputMode}
                onInputModeToggle={() => setInputMode((prev) => (prev === 'hybrid' ? 'stylus' : 'hybrid'))}
                toolType={toolType}
                onToolChange={setToolType}
                eraserSize={eraserSize}
                onEraserSizeChange={setEraserSize}
                onExport={handleExport}
            />
            <View style={styles.canvasArea}>
                {loading ? (
                    <ActivityIndicator size="large" color="#1a73e8" />
                ) : (
                    <>
                        <DrawingCanvas
                            width={screenWidth}
                            height={screenHeight - toolbarHeight - headerHeight}
                            pageWidth={pageWidth}
                            pageHeight={pageHeight}
                            pageCount={pageCount}
                            options={options}
                            history={history}
                            inputMode={inputMode}
                            toolType={toolType}
                            eraserSize={eraserSize}
                            canvasRef={canvasRef}
                        />
                        <TouchableOpacity
                            style={styles.fab}
                            onPress={handleAddPage}
                            activeOpacity={0.7}
                        >
                            <Text style={styles.fabText}>+</Text>
                        </TouchableOpacity>
                    </>
                )}
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#f5f5f5',
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        paddingTop: 24,
        marginBottom: 8,
    },
    backBtn: {
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#f0f0f0',
    },
    backBtnText: {
        fontSize: 22,
        color: '#333',
        fontWeight: '600',
    },
    title: {
        fontSize: 22,
        fontWeight: '700',
        color: '#1a1a1a',
        flex: 1,
        textAlign: 'center',
        marginHorizontal: 8,
    },
    canvasArea: {
        flex: 1,
    },
    fab: {
        position: 'absolute',
        bottom: 24,
        right: 24,
        width: 56,
        height: 56,
        borderRadius: 28,
        backgroundColor: '#4A90D9',
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.3,
        shadowRadius: 4,
        elevation: 6,
    },
    fabText: {
        color: '#fff',
        fontSize: 28,
        fontWeight: '300',
        lineHeight: 30,
    },
    noteId: {
        fontSize: 14,
        color: '#888',
        marginTop: 12,
    },
});
