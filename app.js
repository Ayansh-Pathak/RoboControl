const UART_SERVICE_UUID = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
const UART_RX_CHARACTERISTIC_UUID = '6e400002-b5a3-f393-e0a9-e50e24dcca9e';
const DEVICE_ID_STORAGE_KEY = 'microbitDeviceId';
const connectionStatus = document.getElementById('connectionStatus');
const chooseDeviceButton = document.getElementById('chooseDeviceButton');
const angleDial = document.getElementById('angleDial');
const angleDialFace = document.getElementById('angleDialFace');
const angleDialNeedle = document.getElementById('angleDialNeedle');
const angleDialDegrees = document.getElementById('angleDialDegrees');
const leftArmAngleDial = document.getElementById('leftArmAngleDial');
const leftArmAngleDialFace = document.getElementById('leftArmAngleDialFace');
const leftArmAngleDialNeedle = document.getElementById('leftArmAngleDialNeedle');
const leftArmAngleDialDegrees = document.getElementById('leftArmAngleDialDegrees');
const rightArmAngleDial = document.getElementById('rightArmAngleDial');
const rightArmAngleDialFace = document.getElementById('rightArmAngleDialFace');
const rightArmAngleDialNeedle = document.getElementById('rightArmAngleDialNeedle');
const rightArmAngleDialDegrees = document.getElementById('rightArmAngleDialDegrees');
const speedInput = document.getElementById('speedInput');
let connectedDevice = null;
let uartRxCharacteristic = null;
let commandQueue = Promise.resolve();

if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('service-worker.js').catch(error => {
        console.error('Service worker registration failed:', error);
    });
}

function setConnectionStatus(message) {
    connectionStatus.textContent = message;
}

function disconnectQuietly(device) {
    try {
        if (device && device.gatt && device.gatt.connected) {
            device.gatt.disconnect();
        }
    } catch (error) {
        console.warn('Could not disconnect the micro:bit cleanly:', error);
    }
}

function handleDisconnection(event) {
    if (event.target !== connectedDevice) {
        return;
    }
    connectedDevice = null;
    uartRxCharacteristic = null;
    setConnectionStatus('The micro:bit disconnected. Choose or reconnect it to continue.');
}

async function connectToDevice(device) {
    if (!device || !device.gatt) {
        throw new Error('This device does not support Bluetooth GATT.');
    }

    setConnectionStatus(`Connecting to ${device.name || 'micro:bit'}...`);
    try {
        const server = await device.gatt.connect();
        const service = await server.getPrimaryService(UART_SERVICE_UUID);
        const characteristic = await service.getCharacteristic(UART_RX_CHARACTERISTIC_UUID);
        connectedDevice = device;
        uartRxCharacteristic = characteristic;
        device.addEventListener('gattserverdisconnected', handleDisconnection);
        setConnectionStatus(`Connected to ${device.name || 'micro:bit'}.`);
    } catch (error) {
        disconnectQuietly(device);
        throw error;
    }
}

function sendCommand(command) {
    commandQueue = commandQueue.then(async () => {
        if (!connectedDevice || !connectedDevice.gatt.connected || !uartRxCharacteristic) {
            setConnectionStatus('Connect or reconnect the micro:bit before sending a command.');
            return;
        }

        try {
            const data = new TextEncoder().encode(command);
            if (typeof uartRxCharacteristic.writeValueWithResponse === 'function') {
                await uartRxCharacteristic.writeValueWithResponse(data);
            } else if (typeof uartRxCharacteristic.writeValueWithoutResponse === 'function') {
                await uartRxCharacteristic.writeValueWithoutResponse(data);
            } else {
                await uartRxCharacteristic.writeValue(data);
            }
            setConnectionStatus(`Sent: ${command}`);
        } catch (error) {
            const reason = error && error.message ? ` ${error.message}` : '';
            setConnectionStatus(`Could not send the command.${reason}`);
        }
    });
    return commandQueue;
}

angleDial.addEventListener('input', () => {
    angleDialDegrees.textContent = `${angleDial.value}°`;
    angleDialNeedle.style.transform = `translateX(-50%) rotate(${angleDial.value}deg)`;
});
angleDial.dispatchEvent(new Event('input'));

function setAngleFromPointer(event) {
    const bounds = angleDialFace.getBoundingClientRect();
    const centerX = bounds.left + bounds.width / 2;
    const centerY = bounds.top + bounds.height / 2;
    const radians = Math.atan2(event.clientX - centerX, centerY - event.clientY);
    const degrees = Math.round((radians * 180 / Math.PI + 360) % 360);
    angleDial.value = String(Math.max(40, Math.min(140, degrees)));
    angleDial.dispatchEvent(new Event('input', { bubbles: true }));
}

angleDialFace.addEventListener('pointerdown', event => {
    event.preventDefault();
    angleDialFace.setPointerCapture(event.pointerId);
    setAngleFromPointer(event);
});

angleDialFace.addEventListener('pointermove', event => {
    if (angleDialFace.hasPointerCapture(event.pointerId)) {
        setAngleFromPointer(event);
    }
});

function setArmAngleFromPointer(event, dial, face) {
    const bounds = face.getBoundingClientRect();
    const centerX = bounds.right;
    const centerY = bounds.top + bounds.height / 2;
    const horizontal = (centerX - event.clientX) / bounds.width;
    const vertical = (event.clientY - centerY) / (bounds.height / 2);
    const degrees = Math.round(90 + Math.atan2(vertical, horizontal) * 180 / Math.PI);
    dial.value = String(Math.max(0, Math.min(180, degrees)));
    dial.dispatchEvent(new Event('input', { bubbles: true }));
}

[
    [leftArmAngleDial, leftArmAngleDialFace, leftArmAngleDialNeedle, leftArmAngleDialDegrees],
    [rightArmAngleDial, rightArmAngleDialFace, rightArmAngleDialNeedle, rightArmAngleDialDegrees]
].forEach(([dial, face, needle, degrees]) => {
    dial.addEventListener('input', () => {
        degrees.textContent = `${dial.value}°`;
        needle.style.transform = `translateY(-50%) rotate(${Number(dial.value) - 90}deg)`;
    });
    dial.dispatchEvent(new Event('input'));

    face.addEventListener('pointerdown', event => {
        event.preventDefault();
        face.setPointerCapture(event.pointerId);
        setArmAngleFromPointer(event, dial, face);
    });

    face.addEventListener('pointermove', event => {
        if (face.hasPointerCapture(event.pointerId)) {
            setArmAngleFromPointer(event, dial, face);
        }
    });
});

[
    ['upButton', 'FORWARD\n'],
    ['downButton', 'BACKWARD\n'],
    ['leftButton', 'LEFT\n'],
    ['rightButton', 'RIGHT\n'],
    ['stopButton', 'STOP\n'],
    ['leftPushButton', 'LJ\n'],
    ['rightPushButton', 'RJ\n'],
    ['armUpButton', 'AU\n'],
    ['armDownButton', 'AD\n'],
    ['handsFlatButton', 'HF\n'],
    ['handsUprightButton', 'HU\n'],
    ['punchButton', 'PNCH\n']
].forEach(([buttonId, command]) => {
    document.getElementById(buttonId).addEventListener('click', () => {
        sendCommand(command);
    });
});

document.addEventListener('keydown', event => {
    if (event.target.closest('input, textarea, select, [contenteditable="true"]')) {
        return;
    }

    const buttonId = {
        ArrowUp: 'upButton',
        ArrowDown: 'downButton',
        ArrowLeft: 'leftButton',
        ArrowRight: 'rightButton'
    }[event.key];

    if (buttonId) {
        event.preventDefault();
        document.getElementById(buttonId).click();
    }
});

document.getElementById('goButton').addEventListener('click', () => {
    const speed = Number(speedInput.value);
    const speedPercentage = Number.isFinite(speed) ? Math.max(0, Math.min(100, Math.round(speed))) : 0;
    speedInput.value = String(speedPercentage);
    sendCommand(`${angleDial.value},${leftArmAngleDial.value},${rightArmAngleDial.value},${speedPercentage},GO\n`);
});

async function restoreSelectedDevice() {
    if (!navigator.bluetooth || typeof navigator.bluetooth.requestDevice !== 'function') {
        setConnectionStatus('Bluetooth is unavailable in this browser. Use a supported browser and a secure connection.');
        return;
    }

    let selectedDeviceId = null;
    try {
        selectedDeviceId = window.sessionStorage.getItem(DEVICE_ID_STORAGE_KEY);
    } catch (error) {
        setConnectionStatus('The selected device could not be restored. Choose or reconnect your micro:bit.');
        return;
    }

    if (!selectedDeviceId || typeof navigator.bluetooth.getDevices !== 'function') {
        setConnectionStatus('Choose or reconnect your micro:bit to establish a Bluetooth connection.');
        return;
    }

    try {
        setConnectionStatus('Restoring the selected micro:bit...');
        const devices = await navigator.bluetooth.getDevices();
        const device = devices.find(candidate => candidate.id === selectedDeviceId);
        if (!device) {
            setConnectionStatus('The previously selected device is unavailable. Choose or reconnect your micro:bit.');
            return;
        }
        await connectToDevice(device);
    } catch (error) {
        const reason = error && error.message ? ` ${error.message}` : '';
        setConnectionStatus(`Could not connect to the micro:bit UART service.${reason} Choose a device to retry.`);
    }
}

chooseDeviceButton.addEventListener('click', async () => {
    if (!navigator.bluetooth || typeof navigator.bluetooth.requestDevice !== 'function') {
        setConnectionStatus('Bluetooth is unavailable in this browser. Use a supported browser and a secure connection.');
        return;
    }

    chooseDeviceButton.disabled = true;
    setConnectionStatus('Searching for Bluetooth devices...');
    try {
        const device = await navigator.bluetooth.requestDevice({
            acceptAllDevices: true,
            optionalServices: [UART_SERVICE_UUID]
        });
        try {
            window.sessionStorage.setItem(DEVICE_ID_STORAGE_KEY, device.id);
        } catch (error) {
            setConnectionStatus('The device was selected, but its permission could not be saved for next time.');
        }
        await connectToDevice(device);
    } catch (error) {
        if (error && error.name === 'NotFoundError') {
            setConnectionStatus('Device selection was cancelled. Choose a micro:bit when ready.');
        } else {
            const reason = error && error.message ? ` ${error.message}` : '';
            setConnectionStatus(`Could not connect to the micro:bit UART service.${reason} Choose a device to retry.`);
        }
    } finally {
        chooseDeviceButton.disabled = false;
    }
});

restoreSelectedDevice().catch(error => {
    console.error('Failed to restore the selected micro:bit:', error);
    setConnectionStatus('Could not restore the selected micro:bit. Choose or reconnect it to continue.');
});