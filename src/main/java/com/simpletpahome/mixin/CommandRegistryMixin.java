package com.simpletpahome.mixin;

import com.simpletpahome.SimpleTPAHome;
import net.minecraft.src.CommandHandler;
import net.minecraft.src.ServerCommandManager;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(ServerCommandManager.class)
public abstract class CommandRegistryMixin extends CommandHandler {

    @Inject(method = "<init>", at = @At("TAIL"))
    private void simpletpahome$registerModCommands(CallbackInfo ci) {
        SimpleTPAHome mod = SimpleTPAHome.getInstance();
        if (mod != null) {
            mod.registerCommands(this);
        }
    }
}
