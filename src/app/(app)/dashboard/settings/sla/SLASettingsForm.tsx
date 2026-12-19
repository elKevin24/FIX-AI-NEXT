'use client';

import { useActionState } from 'react';
import { updateSLASettings } from '@/lib/actions/settings-actions';
import { Button, Input, Alert } from '@/components/ui';
import formStyles from '@/components/ui/Form.module.css';
import styles from './SLASettingsForm.module.css';

interface Settings {
    slaWarningPercent: number;
    slaCriticalPercent: number;
    slaEmailEnabled: boolean;
    slaInAppEnabled: boolean;
}

export default function SLASettingsForm({ initialSettings }: { initialSettings: Settings }) {
    const [state, action, isPending] = useActionState(updateSLASettings, null);

    return (
        <form action={action} className={styles['form']}>
            {state?.message && (
                <Alert variant={state.success ? 'success' : 'error'}>
                    {state.message}
                </Alert>
            )}

            <Input 
                label="Umbral de advertencia (%)"
                type="number" 
                name="slaWarningPercent" 
                defaultValue={initialSettings.slaWarningPercent}
                min="1" 
                max="100"
                helper="Genera una alerta cuando el tiempo consumido supere este porcentaje."
            />

            <Input 
                label="Umbral crítico (%)"
                type="number" 
                name="slaCriticalPercent" 
                defaultValue={initialSettings.slaCriticalPercent}
                min="1" 
                max="100"
                helper="Genera una alerta crítica cuando el tiempo consumido supere este porcentaje."
            />

            <div className={styles['notificationsGroup']}>
                <div className={`${formStyles['checkboxGroup']} ${styles['checkboxGroup']}`}>
                    <label className={formStyles['checkboxLabel']}>
                        <input 
                            type="checkbox" 
                            name="slaEmailEnabled" 
                            id="slaEmailEnabled"
                            defaultChecked={initialSettings.slaEmailEnabled}
                            className={formStyles['checkboxInput']}
                        />
                        <span>Habilitar notificaciones por correo</span>
                    </label>
                </div>

                <div className={`${formStyles['checkboxGroup']} ${styles['checkboxGroup']}`}>
                    <label className={formStyles['checkboxLabel']}>
                        <input 
                            type="checkbox" 
                            name="slaInAppEnabled" 
                            id="slaInAppEnabled"
                            defaultChecked={initialSettings.slaInAppEnabled}
                            className={formStyles['checkboxInput']}
                        />
                        <span>Habilitar notificaciones en la aplicación</span>
                    </label>
                </div>
            </div>

            <div className={styles['submitRow']}>
                <Button 
                    type="submit" 
                    variant="primary"
                    size="sm"
                    isLoading={isPending}
                    disabled={isPending}
                >
                    Guardar Configuración SLA
                </Button>
            </div>
        </form>
    );
}
