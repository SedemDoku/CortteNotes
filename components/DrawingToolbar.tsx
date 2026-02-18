import React, { useState } from 'react';
import { View, TouchableOpacity, Text, StyleSheet, Modal } from 'react-native';
import ColorPicker, { Panel1, HueSlider, OpacitySlider, PreviewText } from 'reanimated-color-picker';
import { ToolType } from '../types/drawing';

export type InputMode = 'hybrid' | 'stylus';

interface DrawingToolbarProps {
    onUndo: () => void;
    onRedo: () => void;
    onClear: () => void;
    canUndo: boolean;
    canRedo: boolean;
    onColorChange: (color: string) => void;
    onSizeChange: (size: number) => void;
    currentColor: string;
    currentSize: number;
    inputMode: InputMode;
    onInputModeToggle: () => void;
    toolType: ToolType;
    onToolChange: (tool: ToolType) => void;
    eraserSize: number;
    onEraserSizeChange: (size: number) => void;
    onExport: () => void;
}

const COLORS = ['#000000', '#FF0000', '#00AA00', '#0000FF', '#FF8800', '#8800FF'];
const SIZES = [4, 8, 16, 24, 32];
const ERASER_SIZES = [10, 20, 30, 40, 50];

const TOOLS: { type: ToolType; label: string; icon: string }[] = [
    { type: 'pen', label: 'Pen', icon: '✏️' },
    { type: 'eraser-blend', label: 'Blend', icon: '🧹' },
    { type: 'eraser-smart', label: 'Smart', icon: '✂️' },
];

export default function DrawingToolbar({
    onUndo,
    onRedo,
    onClear,
    canUndo,
    canRedo,
    onColorChange,
    onSizeChange,
    currentColor,
    currentSize,
    inputMode,
    onInputModeToggle,
    toolType,
    onToolChange,
    eraserSize,
    onEraserSizeChange,
    onExport,
}: DrawingToolbarProps) {
    const [showColorPicker, setShowColorPicker] = useState(false);
    const isEraser = toolType !== 'pen';

    return (
        <View style={styles.container}>
            {/* Action buttons */}
            <View style={styles.section}>
                <TouchableOpacity
                    onPress={onUndo}
                    disabled={!canUndo}
                    style={[styles.button, !canUndo && styles.buttonDisabled]}
                >
                    <Text style={styles.buttonText}>↩ Undo</Text>
                </TouchableOpacity>

                <TouchableOpacity
                    onPress={onRedo}
                    disabled={!canRedo}
                    style={[styles.button, !canRedo && styles.buttonDisabled]}
                >
                    <Text style={styles.buttonText}>↪ Redo</Text>
                </TouchableOpacity>

                <TouchableOpacity onPress={onClear} style={[styles.button, styles.clearButton]}>
                    <Text style={styles.buttonText}>✕ Clear</Text>
                </TouchableOpacity>

                <TouchableOpacity
                    onPress={onInputModeToggle}
                    style={[
                        styles.button,
                        inputMode === 'stylus' ? styles.stylusButton : styles.hybridButton,
                    ]}
                >
                    <Text style={styles.buttonText}>
                        {inputMode === 'stylus' ? '✏️ Stylus' : '👆 Hybrid'}
                    </Text>
                </TouchableOpacity>

                <TouchableOpacity onPress={onExport} style={[styles.button, styles.exportButton]}>
                    <Text style={styles.buttonText}>📤 Export</Text>
                </TouchableOpacity>
            </View>

            {/* Tool picker */}
            <View style={styles.section}>
                <Text style={styles.label}>Tool:</Text>
                {TOOLS.map((tool) => (
                    <TouchableOpacity
                        key={tool.type}
                        onPress={() => onToolChange(tool.type)}
                        style={[
                            styles.toolButton,
                            toolType === tool.type && styles.toolButtonActive,
                        ]}
                    >
                        <Text style={styles.toolIcon}>{tool.icon}</Text>
                        <Text
                            style={[
                                styles.toolLabel,
                                toolType === tool.type && styles.toolLabelActive,
                            ]}
                        >
                            {tool.label}
                        </Text>
                    </TouchableOpacity>
                ))}
            </View>

            {/* Color picker — only visible for pen */}
            {!isEraser && (
                <View style={styles.section}>
                    <Text style={styles.label}>Color:</Text>
                    {COLORS.map((color) => (
                        <TouchableOpacity
                            key={color}
                            onPress={() => onColorChange(color)}
                            style={[
                                styles.colorButton,
                                { backgroundColor: color },
                                currentColor === color && styles.colorButtonSelected,
                            ]}
                        />
                    ))}
                    <TouchableOpacity
                        onPress={() => setShowColorPicker(true)}
                        style={[styles.colorButton, styles.addColorButton]}
                    >
                        <Text style={styles.addColorText}>+</Text>
                    </TouchableOpacity>
                </View>
            )}

            {/* Size picker — pen size when pen active, eraser size when eraser active */}
            <View style={styles.section}>
                <Text style={styles.label}>{isEraser ? 'Eraser:' : 'Size:'}</Text>
                {(isEraser ? ERASER_SIZES : SIZES).map((size) => {
                    const active = isEraser ? eraserSize === size : currentSize === size;
                    return (
                        <TouchableOpacity
                            key={size}
                            onPress={() =>
                                isEraser ? onEraserSizeChange(size) : onSizeChange(size)
                            }
                            style={[styles.sizeButton, active && styles.sizeButtonSelected]}
                        >
                            <View
                                style={[
                                    styles.sizeDot,
                                    {
                                        width: Math.min(size, 20),
                                        height: Math.min(size, 20),
                                        borderRadius: Math.min(size, 20) / 2,
                                        backgroundColor: active ? '#fff' : '#333',
                                    },
                                ]}
                            />
                        </TouchableOpacity>
                    );
                })}
            </View>

            <Modal
                visible={showColorPicker}
                transparent={true}
                animationType="fade"
                onRequestClose={() => setShowColorPicker(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <Text style={styles.modalTitle}>Select Color</Text>
                        <ColorPicker
                            style={styles.picker}
                            value={currentColor}
                            onComplete={({ hex }) => onColorChange(hex)}
                            thumbShape="circle"
                            boundedThumb
                        >
                            <Panel1 style={styles.panelStyle} />
                            <HueSlider style={styles.sliderStyle} />
                            <OpacitySlider style={styles.sliderStyle} />
                            <PreviewText style={styles.previewTxt} colorFormat="hex" />
                        </ColorPicker>

                        <TouchableOpacity onPress={() => setShowColorPicker(false)} style={styles.closeButton}>
                            <Text style={styles.closeButtonText}>Done</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        paddingHorizontal: 16,
        paddingVertical: 10,
        backgroundColor: '#f5f5f5',
        borderBottomWidth: 1,
        borderBottomColor: '#ddd',
    },
    section: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 8,
        flexWrap: 'wrap',
    },
    label: {
        marginRight: 10,
        fontWeight: '600',
        fontSize: 13,
        color: '#555',
    },
    button: {
        paddingHorizontal: 14,
        paddingVertical: 8,
        backgroundColor: '#007AFF',
        borderRadius: 8,
        marginRight: 8,
        marginBottom: 8,
    },
    buttonDisabled: {
        backgroundColor: '#bbb',
    },
    clearButton: {
        backgroundColor: '#FF3B30',
    },
    stylusButton: {
        backgroundColor: '#5856D6',
    },
    hybridButton: {
        backgroundColor: '#34C759',
    },
    exportButton: {
        backgroundColor: '#FF9500',
    },
    buttonText: {
        color: 'white',
        fontWeight: '600',
        fontSize: 13,
    },
    toolButton: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 6,
        paddingHorizontal: 10,
        borderRadius: 8,
        backgroundColor: '#e0e0e0',
        marginRight: 8,
        minWidth: 56,
        borderWidth: 2,
        borderColor: 'transparent',
        marginBottom: 8,
    },
    toolButtonActive: {
        borderColor: '#007AFF',
        backgroundColor: '#E3F2FD',
    },
    toolIcon: {
        fontSize: 18,
    },
    toolLabel: {
        fontSize: 10,
        fontWeight: '600',
        color: '#555',
        marginTop: 2,
    },
    toolLabelActive: {
        color: '#007AFF',
    },
    colorButton: {
        width: 30,
        height: 30,
        borderRadius: 15,
        marginRight: 8,
        borderWidth: 2,
        borderColor: 'transparent',
        marginBottom: 8,
    },
    colorButtonSelected: {
        borderColor: '#007AFF',
        borderWidth: 3,
    },
    addColorButton: {
        backgroundColor: '#fff',
        borderWidth: 1,
        borderColor: '#888',
        alignItems: 'center',
        justifyContent: 'center',
    },
    addColorText: {
        fontSize: 20,
        color: '#666',
        marginTop: -2,
        fontWeight: '600',
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
    },
    modalContent: {
        backgroundColor: 'white',
        borderRadius: 16,
        padding: 20,
        width: '100%',
        maxWidth: 320,
        alignItems: 'center',
    },
    modalTitle: {
        fontSize: 18,
        fontWeight: '600',
        marginBottom: 16,
        color: '#333',
    },
    picker: {
        width: '100%',
        gap: 12,
    },
    panelStyle: {
        height: 180,
        borderRadius: 12,
    },
    sliderStyle: {
        height: 30,
        borderRadius: 12,
    },
    previewTxt: {
        color: '#333',
        fontWeight: '600',
        textAlign: 'center',
        marginTop: 8,
    },
    sizeButton: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: '#e0e0e0',
        marginRight: 8,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 8,
    },
    sizeButtonSelected: {
        backgroundColor: '#007AFF',
    },
    sizeDot: {
        backgroundColor: '#333',
    },
    closeButton: {
        marginTop: 16,
        paddingVertical: 10,
        paddingHorizontal: 24,
        backgroundColor: '#007AFF',
        borderRadius: 8,
    },
    closeButtonText: {
        color: 'white',
        fontWeight: '600',
        fontSize: 16,
    },
});
