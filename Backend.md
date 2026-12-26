```typescript
let angleDialDegrees:number = 90;
let leftArmAngleDialDegrees:number = 0;
let rightArmAngleDialDegrees:number = 0;
let speed:number = 100;
let command:string = "STOP";
let isPunching:boolean = false;

function parseCommandValue(value: string, minimum: number, maximum: number, fallback: number): number {
    let parsedValue = parseInt(value.trim());
    if (isNaN(parsedValue)) {
        return fallback;
    }
    return Math.constrain(parsedValue, minimum, maximum);
}

function applyArmAngles(): void {
    pins.servoWritePin(AnalogPin.P2, angleDialDegrees);
    pins.servoWritePin(AnalogPin.P16, angleDialDegrees);
}

function applyHandAngles(): void {
    if (!isPunching) {
        pins.servoWritePin(AnalogPin.P15, leftArmAngleDialDegrees);
        pins.servoWritePin(AnalogPin.P13, rightArmAngleDialDegrees);
    }
}

bluetooth.startUartService();

bluetooth.onUartDataReceived(serial.delimiters(Delimiters.NewLine), function () {
    let rawData = bluetooth.uartReadUntil(serial.delimiters(Delimiters.NewLine)).trim();
    if (rawData.length === 0) {
        return;
    }

    let cmd = rawData.split(",");
    let hasDialValues = cmd.length >= 5;

    if (hasDialValues) {
        angleDialDegrees = parseCommandValue(cmd[0], 40, 140, angleDialDegrees);
        leftArmAngleDialDegrees = parseCommandValue(cmd[1], 0, 180, leftArmAngleDialDegrees);
        rightArmAngleDialDegrees = parseCommandValue(cmd[2], 0, 180, rightArmAngleDialDegrees);
        speed = parseCommandValue(cmd[3], 0, 100, speed);
        command = cmd[4].trim();
        applyArmAngles();
        applyHandAngles();
    } else {
        command = cmd[0].trim();
    }

    let forwardSpeed = Math.round(Math.map(speed, 0, 100, 90, 180));
    let reverseSpeed = Math.round(Math.map(speed, 0, 100, 90, 0));

    switch (command) {
        case "FORWARD":
            pins.servoWritePin(AnalogPin.P0, forwardSpeed);
            pins.servoWritePin(AnalogPin.P1, reverseSpeed);
            break;
        case "BACKWARD":
            pins.servoWritePin(AnalogPin.P0, reverseSpeed);
            pins.servoWritePin(AnalogPin.P1, forwardSpeed);
            break;
        case "LEFT":
            pins.servoWritePin(AnalogPin.P0, reverseSpeed);
            pins.servoWritePin(AnalogPin.P1, reverseSpeed);
            break;
        case "RIGHT":
            pins.servoWritePin(AnalogPin.P0, forwardSpeed);
            pins.servoWritePin(AnalogPin.P1, forwardSpeed);
            break;
        case "STOP":
            pins.servoWritePin(AnalogPin.P0, 90);
            pins.servoWritePin(AnalogPin.P1, 90);
            break;
        case "GO":
            break;
        case "AU":
            angleDialDegrees = 140;
            applyArmAngles();
            break;
        case "AD":
            angleDialDegrees = 40;
            applyArmAngles();
            break;
        case "HF":
            leftArmAngleDialDegrees = 90;
            rightArmAngleDialDegrees = 90;
            applyHandAngles();
            break;
        case "HU":
            leftArmAngleDialDegrees = 0;
            rightArmAngleDialDegrees = 0;
            applyHandAngles();
            break;
        case "LJ":
            if (!isPunching) {
                isPunching = true;
                control.inBackground(function () {
                    pins.servoWritePin(AnalogPin.P15, 90);
                    pins.servoWritePin(AnalogPin.P14, 180);
                    basic.pause(500);
                    pins.servoWritePin(AnalogPin.P14, 0);
                    pins.servoWritePin(AnalogPin.P15, leftArmAngleDialDegrees);
                    isPunching = false;
                });
            }
            break;
        case "RJ":
            if (!isPunching) {
                isPunching = true;
                control.inBackground(function () {
                    pins.servoWritePin(AnalogPin.P13, 90);
                    pins.servoWritePin(AnalogPin.P12, 180);
                    basic.pause(500);
                    pins.servoWritePin(AnalogPin.P12, 0);
                    pins.servoWritePin(AnalogPin.P13, rightArmAngleDialDegrees);
                    isPunching = false;
                });
            }
            break;
        case "PNCH":
            if (!isPunching) {
                isPunching = true;
                control.inBackground(function () {
                    pins.servoWritePin(AnalogPin.P13, 90);
                    pins.servoWritePin(AnalogPin.P15, 90);
                    pins.servoWritePin(AnalogPin.P12, 180);
                    pins.servoWritePin(AnalogPin.P14, 180);
                    basic.pause(600);
                    pins.servoWritePin(AnalogPin.P12, 0);
                    pins.servoWritePin(AnalogPin.P14, 0);
                    pins.servoWritePin(AnalogPin.P13, rightArmAngleDialDegrees);
                    pins.servoWritePin(AnalogPin.P15, leftArmAngleDialDegrees);
                    isPunching = false;
                });
            }
            break;
        default:
            pins.servoWritePin(AnalogPin.P0, 90);
            pins.servoWritePin(AnalogPin.P1, 90);
            control.inBackground(function () {
                led.setBrightness(255);
                basic.showLeds(`
                    # . . . #
                    . # . # .
                    . . # . .
                    . # . # .
                    # . . . #
                `);
                basic.pause(500);
                basic.clearScreen();
            });
            break;
    }
});

bluetooth.onBluetoothDisconnected(function () {
    pins.servoWritePin(AnalogPin.P0, 90);
    pins.servoWritePin(AnalogPin.P1, 90);
    pins.servoWritePin(AnalogPin.P12, 0);
    pins.servoWritePin(AnalogPin.P14, 0);
});
```
