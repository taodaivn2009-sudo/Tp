package com.simpletpahome.mixin;

import com.simpletpahome.SimpleTPAHome;
import net.minecraft.server.MinecraftServer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(MinecraftServer.class)
public abstract class MinecraftServerMixin {

    @Inject(method = "tick", at = @At("TAIL"))
    private void simpletpahome$onServerTick(CallbackInfo ci) {
        SimpleTPAHome mod = SimpleTPAHome.getInstance();
        if (mod != null) {
            mod.onServerTick((MinecraftServer) (Object) this);
        }
    }

    @Inject(method = "stopServer", at = @At("HEAD"))
    private void simpletpahome$onServerStopping(CallbackInfo ci) {
        SimpleTPAHome mod = SimpleTPAHome.getInstance();
        if (mod != null) {
            mod.onServerStopping();
        }
    }
}
