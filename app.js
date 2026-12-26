const UART_SERVICE_UUID = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
const UART_RX_CHARACTERISTIC_UUID = '6e400003-b5a3-f393-e0a9-e50e24dcca9e';
const DEVICE_ID_STORAGE_KEY = 'microbitDeviceId';
const SERVICE_WORKER_PATH = 'service-worker.js';
const FUNCTION_TYPE = 'function';
const NOT_FOUND_ERROR = 'NotFoundError';
const INPUT_EVENT_NAME = 'input';
const HALF_DIVISOR = 2;
const RIGHT_ANGLE_DEGREES = 90;
const HALF_CIRCLE_DEGREES = 180;
const FULL_CIRCLE_DEGREES = 360;
const ANGLE_MIN_DEGREES = 40;
const ANGLE_MAX_DEGREES = 140;
const ANGLE_WRAP_DEGREES = 270;
const ARM_MIN_DEGREES = 0;
const ARM_MAX_DEGREES = 180;
const SPEED_MIN_PERCENT = 0;
const SPEED_MAX_PERCENT = 100;
const ARM_UP_COMMAND = 'AU\n';
const ARM_DOWN_COMMAND = 'AD\n';
const HANDS_FLAT_COMMAND = 'HF\n';
const HANDS_UPRIGHT_COMMAND = 'HU\n';
const COMMAND_BUTTON_PAIRS = [
    ['upButton', 'FORWARD\n'],
    ['downButton', 'BACKWARD\n'],
    ['leftButton', 'LEFT\n'],
    ['rightButton', 'RIGHT\n'],
    ['stopButton', 'STOP\n'],
    ['leftPushButton', 'LJ\n'],
    ['rightPushButton', 'RJ\n'],
    ['armUpButton', ARM_UP_COMMAND],
    ['armDownButton', ARM_DOWN_COMMAND],
    ['handsFlatButton', HANDS_FLAT_COMMAND],
    ['handsUprightButton', HANDS_UPRIGHT_COMMAND],
    ['punchButton', 'PNCH\n']
];
const KEY_TO_BUTTON_ID = new Map([
    ['ArrowUp', 'upButton'],
    ['ArrowDown', 'downButton'],
    ['ArrowLeft', 'leftButton'],
    ['ArrowRight', 'rightButton']
]);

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
const goButton = document.getElementById('goButton');

const armDialConfigs = [
    {
        dial: leftArmAngleDial,
        face: leftArmAngleDialFace,
        needle: leftArmAngleDialNeedle,
        degrees: leftArmAngleDialDegrees
    },
    {
        dial: rightArmAngleDial,
        face: rightArmAngleDialFace,
        needle: rightArmAngleDialNeedle,
        degrees: rightArmAngleDialDegrees
    }
];
const buttonCommandMap = new WeakMap();
const faceConfigMap = new WeakMap();
const dialConfigMap = new WeakMap();

let connectedDevice = null;
let uartRxCharacteristic = null;
let commandQueue = Promise.resolve();

function handleServiceWorkerError(error) {
    console.error('Service worker registration failed:', error);
}

function handleUnexpectedCommandError(error) {
    console.error('Command queue failed unexpectedly:', error);
}

function handleRestoreError(error) {
    console.error('Failed to restore the selected micro:bit:', error);
    setConnectionStatus('Could not restore the selected micro:bit. Choose or reconnect it to continue.');
}

function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
        const registrationPromise = navigator.serviceWorker.register(SERVICE_WORKER_PATH);
        registrationPromise.catch(handleServiceWorkerError);
    }
}

function setConnectionStatus(message) {
    if (connectionStatus) {
        connectionStatus.textContent = message;
    }
}

/**
 * @typedef {Object} WebBluetoothApi
 * @property {function({acceptAllDevices?: boolean, optionalServices?: string[]}): Promise<any>} requestDevice
 * @property {function(): Promise<any[]>} getDevices
 */

/** @returns {WebBluetoothApi | undefined} */
function getBluetoothApi() {
    return Reflect.get(navigator, 'bluetooth');
}

function isFunction(value) {
    return FUNCTION_TYPE === typeof value;
}

function isBluetoothRequestAvailable() {
    const bluetooth = getBluetoothApi();
    let available = false;
    if (bluetooth) {
        available = isFunction(bluetooth.requestDevice);
    }
    return available;
}

function isBluetoothGetDevicesAvailable() {
    const bluetooth = getBluetoothApi();
    let available = false;
    if (bluetooth) {
        available = isFunction(bluetooth.getDevices);
    }
    return available;
}

function hasGattConnection(device) {
    return Boolean(device && device.gatt && device.gatt.connected);
}

function isDeviceConnected() {
    const gattConnected = hasGattConnection(connectedDevice);
    return Boolean(gattConnected && uartRxCharacteristic);
}

function getErrorSuffix(error) {
    let reason = '';
    if (error && error.message) {
        reason = ` ${error.message}`;
    }
    return reason;
}

function getDeviceDisplayName(device) {
    let name = 'micro:bit';
    if (device && device.name) {
        name = device.name;
    }
    return name;
}

function clampValue(value, minimum, maximum) {
    const capped = Math.min(maximum, value);
    return Math.max(minimum, capped);
}

function dispatchInputEvent(element, bubbles) {
    const inputEvent = new Event(INPUT_EVENT_NAME, { bubbles });
    element.dispatchEvent(inputEvent);
}

function setDialValue(dial, value) {
    if (dial) {
        dial.value = String(value);
        dispatchInputEvent(dial, false);
    }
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
    if (event.target === connectedDevice) {
        connectedDevice = null;
        uartRxCharacteristic = null;
        setConnectionStatus('The micro:bit disconnected. Choose or reconnect it to continue.');
    }
}

function hasGattSupport(device) {
    return Boolean(device && device.gatt);
}

async function connectToDevice(device) {
    if (!hasGattSupport(device)) {
        throw new Error('This device does not support Bluetooth GATT.');
    }

    if (connectedDevice && connectedDevice !== device) {
        connectedDevice.removeEventListener('gattserverdisconnected', handleDisconnection);
        disconnectQuietly(connectedDevice);
        connectedDevice = null;
        uartRxCharacteristic = null;
    }

    const displayName = getDeviceDisplayName(device);
    setConnectionStatus(`Connecting to ${displayName}...`);
    try {
        const server = await device.gatt.connect();
        const service = await server.getPrimaryService(UART_SERVICE_UUID);
        const characteristic = await service.getCharacteristic(UART_RX_CHARACTERISTIC_UUID);
        connectedDevice = device;
        uartRxCharacteristic = characteristic;
        device.removeEventListener('gattserverdisconnected', handleDisconnection);
        device.addEventListener('gattserverdisconnected', handleDisconnection);
        setConnectionStatus(`Connected to ${displayName}.`);
    } catch (error) {
        disconnectQuietly(device);
        throw error;
    }
}

function selectWriteMethod(characteristic) {
    const props = characteristic.properties || {};
    const canWriteWithResponse = Boolean(props.write);
    const writeWithoutResponseProp = Reflect.get(props, 'writeWithoutResponse');
    const canWriteWithoutResponse = Boolean(writeWithoutResponseProp);
    const hasWriteWithResponse = isFunction(characteristic.writeValueWithResponse);
    const hasWriteWithoutResponse = isFunction(characteristic.writeValueWithoutResponse);

    let method = null;
    if (canWriteWithResponse && hasWriteWithResponse) {
        method = characteristic.writeValueWithResponse;
    } else if (canWriteWithoutResponse && hasWriteWithoutResponse) {
        method = characteristic.writeValueWithoutResponse;
    }

    if (!method) {
        if (hasWriteWithResponse) {
            method = characteristic.writeValueWithResponse;
        } else if (hasWriteWithoutResponse) {
            method = characteristic.writeValueWithoutResponse;
        }
    }

    return method;
}

async function writeCharacteristicData(characteristic, data) {
    const preferredMethod = selectWriteMethod(characteristic);
    if (preferredMethod) {
        await preferredMethod.call(characteristic, data);
    } else {
        await characteristic.writeValue(data);
    }
}

function syncDialsForPreset(command) {
    switch (command) {
        case ARM_UP_COMMAND:
            setDialValue(angleDial, ANGLE_MAX_DEGREES);
            break;
        case ARM_DOWN_COMMAND:
            setDialValue(angleDial, ANGLE_MIN_DEGREES);
            break;
        case HANDS_FLAT_COMMAND:
            setDialValue(leftArmAngleDial, RIGHT_ANGLE_DEGREES);
            setDialValue(rightArmAngleDial, RIGHT_ANGLE_DEGREES);
            break;
        case HANDS_UPRIGHT_COMMAND:
            setDialValue(leftArmAngleDial, ARM_MIN_DEGREES);
            setDialValue(rightArmAngleDial, ARM_MIN_DEGREES);
            break;
        default:
            break;
    }
}

async function executeQueuedCommand(command) {
    const connected = isDeviceConnected();
    if (connected) {
        try {
            const encoder = new TextEncoder();
            const data = encoder.encode(command);
            await writeCharacteristicData(uartRxCharacteristic, data);
            syncDialsForPreset(command);
            setConnectionStatus(`Sent: ${command}`);
        } catch (error) {
            const reason = getErrorSuffix(error);
            setConnectionStatus(`Could not send the command.${reason}`);
        }
    } else {
        setConnectionStatus('Connect or reconnect the micro:bit before sending a command.');
    }
}

function sendCommand(command) {
    const boundTask = executeQueuedCommand.bind(null, command);
    commandQueue = commandQueue.then(boundTask);
    return commandQueue;
}

function queueCommand(command) {
    const promise = sendCommand(command);
    promise.catch(handleUnexpectedCommandError);
}

function updateAngleDialDisplay() {
    if (angleDial && angleDialDegrees && angleDialNeedle) {
        angleDialDegrees.textContent = `${angleDial.value}°`;
        angleDialNeedle.style.transform = `translateX(-50%) rotate(${angleDial.value}deg)`;
    }
}

function setAngleFromPointer(event) {
    if (angleDial && angleDialFace) {
        const bounds = angleDialFace.getBoundingClientRect();
        const centerX = bounds.left + bounds.width / HALF_DIVISOR;
        const centerY = bounds.top + bounds.height / HALF_DIVISOR;
        const radians = Math.atan2(event.clientX - centerX, centerY - event.clientY);
        const rawDegrees = (radians * HALF_CIRCLE_DEGREES / Math.PI + FULL_CIRCLE_DEGREES) % FULL_CIRCLE_DEGREES;
        const degrees = Math.round(rawDegrees);
        let clampedDegrees = clampValue(degrees, ANGLE_MIN_DEGREES, ANGLE_MAX_DEGREES);
        if (ANGLE_WRAP_DEGREES < degrees) {
            clampedDegrees = ANGLE_MIN_DEGREES;
        }
        angleDial.value = String(clampedDegrees);
        dispatchInputEvent(angleDial, true);
    }
}

function handleAngleDialPointerDown(event) {
    event.preventDefault();
    angleDialFace.setPointerCapture(event.pointerId);
    setAngleFromPointer(event);
}

function handleAngleDialPointerMove(event) {
    if (angleDialFace.hasPointerCapture(event.pointerId)) {
        setAngleFromPointer(event);
    }
}

function hasDialElements(config) {
    let valid = false;
    if (config && config.dial) {
        valid = Boolean(config.degrees && config.needle);
    }
    return valid;
}

function updateArmAngleDialDisplay(event) {
    const config = dialConfigMap.get(event.currentTarget);
    if (hasDialElements(config)) {
        const angleValue = Number(config.dial.value);
        const needleRotation = RIGHT_ANGLE_DEGREES - angleValue;
        config.degrees.textContent = `${config.dial.value}°`;
        config.needle.style.transform = `translateY(-50%) rotate(${needleRotation}deg)`;
    }
}

function setArmAngleFromPointer(event, config) {
    const bounds = config.face.getBoundingClientRect();
    const centerX = bounds.right;
    const centerY = bounds.top + bounds.height / HALF_DIVISOR;
    const horizontalDelta = (centerX - event.clientX) / bounds.width;
    const horizontal = Math.max(0, horizontalDelta);
    const vertical = (event.clientY - centerY) / (bounds.height / HALF_DIVISOR);
    const radians = Math.atan2(vertical, horizontal);
    const rawDegrees = RIGHT_ANGLE_DEGREES + radians * HALF_CIRCLE_DEGREES / Math.PI;
    const degrees = Math.round(rawDegrees);
    const clampedDegrees = clampValue(degrees, ARM_MIN_DEGREES, ARM_MAX_DEGREES);
    config.dial.value = String(clampedDegrees);
    dispatchInputEvent(config.dial, true);
}

function handleArmDialPointerDown(event) {
    const config = faceConfigMap.get(event.currentTarget);
    if (config) {
        event.preventDefault();
        config.face.setPointerCapture(event.pointerId);
        setArmAngleFromPointer(event, config);
    }
}

function handleArmDialPointerMove(event) {
    const config = faceConfigMap.get(event.currentTarget);
    if (config && config.face.hasPointerCapture(event.pointerId)) {
        setArmAngleFromPointer(event, config);
    }
}

function setupAngleDial() {
    if (angleDial) {
        angleDial.addEventListener(INPUT_EVENT_NAME, updateAngleDialDisplay);
        dispatchInputEvent(angleDial, false);
    }
    if (angleDialFace) {
        angleDialFace.addEventListener('pointerdown', handleAngleDialPointerDown);
        angleDialFace.addEventListener('pointermove', handleAngleDialPointerMove);
    }
}

function setupArmAngleDials() {
    for (const config of armDialConfigs) {
        if (config.dial) {
            dialConfigMap.set(config.dial, config);
            config.dial.addEventListener(INPUT_EVENT_NAME, updateArmAngleDialDisplay);
            dispatchInputEvent(config.dial, false);
        }
        if (config.face && config.dial) {
            faceConfigMap.set(config.face, config);
            config.face.addEventListener('pointerdown', handleArmDialPointerDown);
            config.face.addEventListener('pointermove', handleArmDialPointerMove);
        }
    }
}

function handleCommandButtonClick(event) {
    const command = buttonCommandMap.get(event.currentTarget);
    if (command) {
        queueCommand(command);
    }
}

function setupCommandButtons() {
    for (const pair of COMMAND_BUTTON_PAIRS) {
        const buttonId = pair[0];
        const command = pair[1];
        const button = document.getElementById(buttonId);
        if (button) {
            buttonCommandMap.set(button, command);
            button.addEventListener('click', handleCommandButtonClick);
        }
    }
}

function isEditableTarget(target) {
    let editable = false;
    if (target instanceof Element) {
        const matched = target.closest('input, textarea, select, [contenteditable="true"]');
        editable = Boolean(matched);
    }
    return editable;
}

function handleKeyDown(event) {
    const isRepeated = Boolean(event.repeat);
    const isEditable = isEditableTarget(event.target);
    if (!isRepeated && !isEditable) {
        const buttonId = KEY_TO_BUTTON_ID.get(event.key);
        if (buttonId) {
            const button = document.getElementById(buttonId);
            if (button) {
                event.preventDefault();
                button.click();
            }
        }
    }
}

function getNormalizedSpeed() {
    let speedPercentage = SPEED_MIN_PERCENT;
    if (speedInput) {
        const speed = Number(speedInput.value);
        if (Number.isFinite(speed)) {
            const roundedSpeed = Math.round(speed);
            speedPercentage = clampValue(roundedSpeed, SPEED_MIN_PERCENT, SPEED_MAX_PERCENT);
        }
        speedInput.value = String(speedPercentage);
    }
    return speedPercentage;
}

function getDialValueOrDefault(dial, fallbackValue) {
    let result = String(fallbackValue);
    if (dial) {
        result = dial.value;
    }
    return result;
}

function handleGoButtonClick() {
    const speedPercentage = getNormalizedSpeed();
    const angle = getDialValueOrDefault(angleDial, RIGHT_ANGLE_DEGREES);
    const leftArm = getDialValueOrDefault(leftArmAngleDial, ARM_MIN_DEGREES);
    const rightArm = getDialValueOrDefault(rightArmAngleDial, ARM_MIN_DEGREES);
    queueCommand(`${angle},${leftArm},${rightArm},${speedPercentage},GO\n`);
}

function readStoredDeviceId() {
    let readResult;
    try {
        const storedId = window.sessionStorage.getItem(DEVICE_ID_STORAGE_KEY);
        readResult = { ok: true, id: storedId };
    } catch {
        readResult = { ok: false, id: null };
    }
    return readResult;
}

function findDeviceById(devices, selectedDeviceId) {
    let matchedDevice = null;
    for (const candidate of devices) {
        if (!matchedDevice && candidate.id === selectedDeviceId) {
            matchedDevice = candidate;
        }
    }
    return matchedDevice;
}

async function connectRestoredDevice(selectedDeviceId) {
    try {
        setConnectionStatus('Restoring the selected micro:bit...');
        const bluetooth = getBluetoothApi();
        let devices = [];
        if (bluetooth) {
            devices = await bluetooth.getDevices();
        }
        const matchedDevice = findDeviceById(devices, selectedDeviceId);
        if (matchedDevice) {
            await connectToDevice(matchedDevice);
        } else {
            setConnectionStatus('The previously selected device is unavailable. Choose or reconnect your micro:bit.');
        }
    } catch (error) {
        const reason = getErrorSuffix(error);
        setConnectionStatus(`Could not connect to the micro:bit UART service.${reason} Choose a device to retry.`);
    }
}

async function restoreSelectedDevice() {
    if (isBluetoothRequestAvailable()) {
        const storedResult = readStoredDeviceId();
        if (storedResult.ok) {
            if (storedResult.id && isBluetoothGetDevicesAvailable()) {
                await connectRestoredDevice(storedResult.id);
            } else {
                setConnectionStatus('Choose or reconnect your micro:bit to establish a Bluetooth connection.');
            }
        } else {
            setConnectionStatus('The selected device could not be restored. Choose or reconnect your micro:bit.');
        }
    } else {
        setConnectionStatus('Bluetooth is unavailable in this browser. Use a supported browser and a secure connection.');
    }
}

function handleDeviceSelectionError(error) {
    if (error && NOT_FOUND_ERROR === error.name) {
        setConnectionStatus('Device selection was cancelled. Choose a micro:bit when ready.');
    } else {
        const reason = getErrorSuffix(error);
        setConnectionStatus(`Could not connect to the micro:bit UART service.${reason} Choose a device to retry.`);
    }
}

async function handleChooseDeviceClick() {
    const bluetooth = getBluetoothApi();
    if (bluetooth && isFunction(bluetooth.requestDevice)) {
        chooseDeviceButton.disabled = true;
        setConnectionStatus('Searching for Bluetooth devices...');
        try {
            const device = await bluetooth.requestDevice({
                acceptAllDevices: true,
                optionalServices: [UART_SERVICE_UUID]
            });
            try {
                window.sessionStorage.setItem(DEVICE_ID_STORAGE_KEY, device.id);
            } catch {
                console.warn('Could not save the selected micro:bit device ID in sessionStorage.');
            }
            await connectToDevice(device);
        } catch (error) {
            handleDeviceSelectionError(error);
        } finally {
            chooseDeviceButton.disabled = false;
        }
    } else {
        setConnectionStatus('Bluetooth is unavailable in this browser. Use a supported browser and a secure connection.');
    }
}

function initializeApplication() {
    registerServiceWorker();
    setupAngleDial();
    setupArmAngleDials();
    setupCommandButtons();
    document.addEventListener('keydown', handleKeyDown);
    if (goButton) {
        goButton.addEventListener('click', handleGoButtonClick);
    }
    if (chooseDeviceButton) {
        chooseDeviceButton.addEventListener('click', handleChooseDeviceClick);
    }
    const restorePromise = restoreSelectedDevice();
    restorePromise.catch(handleRestoreError);
}

initializeApplication();
