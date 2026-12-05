import './process-handlers.js'
import './mqtt.js'
import state from './state.js'
import ring from './ring.js'
import utils from './utils.js'
import webService from './web-service.js'
import chalk from 'chalk'
import isOnline from 'is-online'
import debugModule from 'debug'
import fs from 'fs'
import path from 'path'
import { createRequire } from 'module'

const debug = debugModule('ring-mqtt')

// Ring changed the encryption of push notifications at the end of October 2026.
// @eneris/push-receiver < 4.4.0 can no longer decrypt them, so ding/motion events
// never reach MQTT/Home Assistant (see iobroker-community-adapters/ioBroker.ring#1056).
const MIN_PUSH_RECEIVER_VERSION = [4, 4, 0]

function getPushReceiverVersion() {
    try {
        const ringRequire = createRequire(createRequire(import.meta.url).resolve('@tsightler/ring-client-api'))
        let dir = path.dirname(ringRequire.resolve('@eneris/push-receiver'))
        while (dir !== path.dirname(dir)) {
            const pkgFile = path.join(dir, 'package.json')
            if (fs.existsSync(pkgFile)) {
                const pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8'))
                if (pkg.name === '@eneris/push-receiver') {
                    return pkg.version
                }
            }
            dir = path.dirname(dir)
        }
    } catch {
        // Ignore, version check is informational only
    }
    return null
}

function isPushReceiverVersionOk(version) {
    const parsed = /^(\d+)\.(\d+)\.(\d+)/.exec(version || '')
    if (!parsed) {
        return false
    }
    const current = parsed.slice(1).map(Number)
    for (let i = 0; i < 3; i++) {
        if (current[i] !== MIN_PUSH_RECEIVER_VERSION[i]) {
            return current[i] > MIN_PUSH_RECEIVER_VERSION[i]
        }
    }
    return true
}

export default new class Main {
    constructor() {
        console.warn = (message) => {
            const suppressedMessages = [
                /^Retry\.\.\./,
                /PHONE_REGISTRATION_ERROR/,
                /Message dropped as it could not be decrypted:/
            ]

            if (/Message dropped as it could not be decrypted:/.test(message) && !this.decryptWarningShown) {
                // Show the first decryption failure once, as it means ding/motion events are lost
                this.decryptWarningShown = true
                debug(chalk.yellow('A Ring push notification could not be decrypted, ding/motion events may be missed.'))
                debug(chalk.yellow(`Installed @eneris/push-receiver version: ${getPushReceiverVersion() || 'unknown'}`))
            }

            if (!suppressedMessages.some(suppressedMessages => suppressedMessages.test(message))) {
                console.error(message)
            }
        }

        this.checkPushReceiverVersion()

        utils.event.on('generated_token', (generatedToken) => {
            this.init(generatedToken)
        })

        this.init()
    }

    async init(generatedToken) {
        if (!state.valid) {
            await state.init()
        }

        // For the HA addon, Web UI is always started
        if (process.env.RUNMODE === 'addon') {
            webService.start(state.data.systemId)
        }

        const hasToken = state.data.ring_token || generatedToken
        if (!hasToken) {
            this.handleNoToken()
            return
        }

        await this.waitForNetwork()
        await this.attemptRingConnection(generatedToken)
    }

    checkPushReceiverVersion() {
        if (process.env.RING_MQTT_ADDON_VERSION) {
            debug(`Home Assistant add-on version: ${process.env.RING_MQTT_ADDON_VERSION}`)
        }
        const version = getPushReceiverVersion()
        if (isPushReceiverVersionOk(version)) {
            debug(`Using @eneris/push-receiver ${version} for Ring push notifications`)
        } else {
            debug(chalk.red(`@eneris/push-receiver ${version || 'unknown'} is installed, but at least ${MIN_PUSH_RECEIVER_VERSION.join('.')} is required.`))
            debug(chalk.red('Ring push notifications (doorbell dings, motion) cannot be decrypted with older versions and will not reach Home Assistant.'))
            debug(chalk.red('Reinstall the dependencies (npm install) or rebuild the Docker image to fix this.'))
        }
    }

    async waitForNetwork() {
        while (!(await isOnline())) {
            debug(chalk.yellow('Network is offline, waiting 10 seconds to check again...'))
            await utils.sleep(10)
        }
    }

    async attemptRingConnection(generatedToken) {
        if (!await ring.init(state, generatedToken)) {
            debug(chalk.red('Failed to connect to Ring API using saved token, generate a new token using the Web UI'))
            debug(chalk.red('or wait 60 seconds to automatically retry authentication using the existing token'))
            webService.start(state.data.systemId)
            await utils.sleep(60)

            if (!ring.client) {
                debug(chalk.yellow('Retrying authentication with existing saved token...'))
                this.init()
            }
        }
    }

    handleNoToken() {
        if (process.env.RUNMODE === 'addon') {
            debug(chalk.red('No refresh token was found in state file, generate a token using the addon Web UI'))
        } else {
            webService.start(state.data.systemId)
            debug(chalk.red('No refresh token was found in the state file, use the Web UI at http://<host_ip_address>:55123/ to generate a token.'))
        }
    }
}