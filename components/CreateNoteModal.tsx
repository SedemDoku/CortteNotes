import React, { useState } from 'react';
import { Modal, View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';

interface CreateNoteModalProps {
    visible: boolean;
    onClose: () => void;
    onCreate: (name: string) => void;
}

export default function CreateNoteModal({ visible, onClose, onCreate }: CreateNoteModalProps) {
    const [noteName, setNoteName] = useState('');

    const handleCreate = () => {
        if (noteName.trim()) {
            onCreate(noteName.trim());
            setNoteName('');
        }
    };

    return (
        <Modal
            visible={visible}
            transparent
            animationType="fade"
            onRequestClose={onClose}
        >
            <View style={styles.overlay}>
                <View style={styles.modal}>
                    <Text style={styles.title}>Create New Note</Text>
                    <TextInput
                        style={styles.input}
                        placeholder="Enter note name"
                        value={noteName}
                        onChangeText={setNoteName}
                        autoFocus
                    />
                    <View style={styles.actions}>
                        <TouchableOpacity style={styles.button} onPress={onClose}>
                            <Text style={styles.buttonText}>Cancel</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={[styles.button, styles.primary]} onPress={handleCreate}>
                            <Text style={[styles.buttonText, styles.primaryText]}>Create</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.3)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    modal: {
        width: 320,
        backgroundColor: '#fff',
        borderRadius: 12,
        padding: 24,
        alignItems: 'stretch',
        elevation: 4,
    },
    title: {
        fontSize: 20,
        fontWeight: '600',
        marginBottom: 16,
        textAlign: 'center',
    },
    input: {
        borderWidth: 1,
        borderColor: '#ccc',
        borderRadius: 8,
        padding: 10,
        fontSize: 16,
        marginBottom: 20,
    },
    actions: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        gap: 12,
    },
    button: {
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 8,
        backgroundColor: '#eee',
    },
    buttonText: {
        fontSize: 16,
        color: '#333',
    },
    primary: {
        backgroundColor: '#1a73e8',
    },
    primaryText: {
        color: '#fff',
        fontWeight: '600',
    },
});
