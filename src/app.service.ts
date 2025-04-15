import { Inject, Injectable, OnApplicationBootstrap } from '@nestjs/common';
import { RAGService } from './rag/rag.service';

@Injectable()
export class AppService implements OnApplicationBootstrap {

  constructor(@Inject('RAG') private readonly rag: RAGService) {}

  async onApplicationBootstrap() {
    //await this.rag.addText([
    //  `Informations sur les employés :
    //    - Julien Grasswill – CEO 
    //    - Maxime Woerly – CEO 
    //    - Gaëlle Fontaine – Directrice générale 
    //    - Chloé Guittet – Communication Manager 
    //    - Jordan Sutter – Product Manager 
    //    - Arnaud Ritti – Solutions Architect 
    //    - Wilfried Saint-Marc – UX & Innovation Manager 
    //    - Sébastien Lorentz – Creative Manager 
    //    - Lucas Vigneron – Développeur Back-End`,
    //])
    //await this.rag.addText([
    //  `Services et expertise L’Agence Adeliom propose : 
    //    - Stratégie digitale 
    //    - UX/UI Design 
    //    - Développement web et mobile 
    //    - Web analyse et conversion (CRO) 
    //    - Formation et coaching`
    //])
    //await this.rag.addSitemap('https://adeliom.com/expertise-sitemap.xml')
    //await this.rag.addSitemap('https://adeliom.com/realisations-sitemap.xml')

    //const test = await this.rag.getVectorStore().similaritySearchWithScore("poste de maxime woerly")
    //console.log(test)
    //return;
    
  }
}
