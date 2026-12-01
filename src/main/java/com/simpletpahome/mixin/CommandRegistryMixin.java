package com.simpletpahome.mixin;

import com.simpletpahome.SimpleTPAHome;
import net.minecraft.server.command.handler.CommandManager;
import net.minecraft.server.command.handler.CommandRegistry;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(CommandManager.class)
public abstract class CommandRegistryMixin extends CommandRegistry {

    @Inject(method = "<init>", at = @At("TAIL"))
    private void simpletpahome$registerModCommands(CallbackInfo ci) {
        SimpleTPAHome mod = SimpleTPAHome.getInstance();
        if (mod != null) {
            mod.registerCommands(this);
        }
    }
}
