package com.simpletpahome.mixin;

import com.simpletpahome.SimpleTPAHome;
import net.minecraft.src.EntityPlayerMP;
import net.minecraft.src.ServerConfigurationManager;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(ServerConfigurationManager.class)
public abstract class PlayerManagerMixin {

    @Inject(method = "playerLoggedIn", at = @At("TAIL"))
    private void simpletpahome$onPlayerJoin(EntityPlayerMP player, CallbackInfo ci) {
        SimpleTPAHome mod = SimpleTPAHome.getInstance();
        if (mod != null && player != null) {
            mod.onPlayerJoin(player);
        }
    }

    @Inject(method = "playerLoggedOut", at = @At("HEAD"))
    private void simpletpahome$onPlayerDisconnect(EntityPlayerMP player, CallbackInfo ci) {
        SimpleTPAHome mod = SimpleTPAHome.getInstance();
        if (mod != null && player != null) {
            mod.onPlayerDisconnect(player);
        }
    }
}
