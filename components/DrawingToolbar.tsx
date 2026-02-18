import React from 'react';
import { View, TouchableOpacity, Text, StyleSheet } from 'react-native';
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
    { type: 'eraser-color', label: 'Color', icon: '🖌️' },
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
    },
    colorButtonSelected: {
        borderColor: '#007AFF',
        borderWidth: 3,
    },
    sizeButton: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: '#e0e0e0',
        marginRight: 8,
        alignItems: 'center',
        justifyContent: 'center',
    },
    sizeButtonSelected: {
        backgroundColor: '#007AFF',
    },
    sizeDot: {
        backgroundColor: '#333',
    },
});
